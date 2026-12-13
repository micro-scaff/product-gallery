/**
 * 连接项目 MySQL，维护数据表和首个管理员及系统设置。
 */
package database

import (
	"errors"
	"log"
	"os"
	"time"

	"product-gallery/conf"
	"product-gallery/models"
	"product-gallery/utils"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

/**
 * Connect 打开项目数据库并应用首期迁移。
 * @param config 本次服务启动的数据库及初始管理员配置。
 * @returns 可用的数据库连接和连接、迁移或初始化错误。
 */
func Connect(config conf.Config) (*gorm.DB, error) {
	// GORM receives a DSN from conf so credentials stay outside controllers.
	options := &gorm.Config{}
	if config.App.IsProduction() {
		options.Logger = logger.New(log.New(os.Stderr, "", log.LstdFlags), logger.Config{
			SlowThreshold:        time.Second,
			LogLevel:             logger.Warn,
			ParameterizedQueries: true,
		})
	}
	db, err := gorm.Open(mysql.Open(config.Database.DSN()), options)
	if err != nil {
		return nil, err
	}
	// AutoMigrate is enough for the local first-stage project. If production
	// migration control is needed later, this is the single point to replace.
	if err := db.AutoMigrate(
		&models.Admin{},
		&models.User{},
		&models.VisitorDevice{},
		&models.Product{},
		&models.ChatBinding{},
		&models.SystemSetting{},
		&models.AuditLog{},
	); err != nil {
		return nil, err
	}
	if err := seedDefaults(db, config.SuperAdmin, config.App.IsProduction()); err != nil {
		return nil, err
	}
	return db, nil
}

/**
 * seedDefaults 只在缺少初始记录时建立超级管理员和全局聊天配置。
 * @param db 已迁移的项目数据库。
 * @param superAdmin 初始管理员账号与密码。已有管理员保留原配置。
 * @param production 是否拒绝使用已知开发密码的已有管理员。
 * @returns 初始化写入错误，记录已存在或初始化成功时返回 nil。
 */
func seedDefaults(db *gorm.DB, superAdmin conf.SuperAdminConfig, production bool) error {
	var admin models.Admin
	err := db.Where("role = ?", "super_admin").First(&admin).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		if superAdmin.Username == "" || superAdmin.Password == "" {
			return errors.New("首次启动必须配置超级管理员账号和密码")
		}
		admin = models.Admin{
			ID:       utils.NewID("adm"),
			Role:     "super_admin",
			Username: superAdmin.Username,
			Password: superAdmin.Password,
			Status:   "active",
		}
		if err := db.Create(&admin).Error; err != nil {
			return err
		}
	} else if err != nil {
		return err
	} else if production && admin.Password == conf.DefaultAdminPassword {
		return errors.New("已有超级管理员仍使用开发密码，请在切换到生产环境前更换密码")
	}

	var setting models.SystemSetting
	err = db.Where("`key` = ?", "chat.global_policy").First(&setting).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		// New installations allow chat by default; individual products can still
		// disable chat through product.chat_policy.
		setting = models.SystemSetting{
			Key:   "chat.global_policy",
			Value: "enabled",
		}
		return db.Create(&setting).Error
	}
	return err
}
