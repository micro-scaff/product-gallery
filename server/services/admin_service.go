/**
 * 管理普通管理员账号和咨询接待方资格。
 */
package services

import (
	"errors"

	"product-gallery/models"
	"product-gallery/utils"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type AdminService struct {
	db *gorm.DB
}

// NewAdminService receives the shared GORM connection.
func NewAdminService(db *gorm.DB) *AdminService {
	return &AdminService{db: db}
}

// List returns administrators in newest-first order for the management table.
func (s *AdminService) List(page int, pageSize int, offset int) ([]models.Admin, int64, error) {
	var admins []models.Admin
	var total int64
	query := s.db.Model(&models.Admin{})
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	err := query.Order("created_at desc").Limit(pageSize).Offset(offset).Find(&admins).Error
	return admins, total, err
}

// Create always creates an ordinary admin; the super admin is seeded separately.
func (s *AdminService) Create(username string, password string) (models.Admin, error) {
	admin := models.Admin{
		ID:       utils.NewID("adm"),
		Role:     "admin",
		Username: username,
		Password: password,
		Status:   "active",
	}
	return admin, s.db.Create(&admin).Error
}

/**
 * Update 更新普通管理员，停用前确认其商品和未关闭会话已办完交接。
 * @param id 管理员业务 ID。
 * @param username 新账号名，空串保留旧值。
 * @param status 新账号状态，空串保留旧值。
 * @returns 更新后的管理员与权限、交接和数据库错误。
 */
func (s *AdminService) Update(id string, username string, status string) (models.Admin, error) {
	var admin models.Admin
	err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&admin, "id = ?", id).Error; err != nil {
			return err
		}
		if admin.Role == "super_admin" {
			return errors.New("超级管理员不允许在后台编辑")
		}
		if username != "" {
			admin.Username = username
		}
		switch status {
		case "":
		case "active":
			admin.Status = status
		case "disabled":
			var products, chats int64
			if err := tx.Model(&models.Product{}).Where("owner_admin_id = ? AND status <> ?", id, "deleted").Count(&products).Error; err != nil {
				return err
			}
			if err := tx.Model(&models.ChatBinding{}).Where("receiver_admin_id = ? AND status <> ?", id, "closed").Count(&chats).Error; err != nil {
				return err
			}
			if products != 0 || chats != 0 {
				return errors.New("禁用前请先转交该管理员名下的商品和会话")
			}
			admin.Status = status
		default:
			return errors.New("管理员状态不正确")
		}
		return tx.Save(&admin).Error
	})
	return admin, err
}

/**
 * ResetPassword 修改普通管理员的密码。
 * @param id 管理员业务 ID。
 * @param password 新密码。
 * @returns 目标不可操作或保存失败时的错误。
 */
func (s *AdminService) ResetPassword(id string, password string) error {
	result := s.db.Model(&models.Admin{}).Where("id = ? AND role = ?", id, "admin").Update("password", password)
	if result.Error == nil && result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return result.Error
}

/**
 * SuperAdminID 返回启用的超级管理员，作为未指派咨询的接待方。
 * @returns 超级管理员业务 ID，不存在时返回空串。
 */
func (s *AdminService) SuperAdminID() string {
	var admin models.Admin
	if err := s.db.Where("role = ? AND status = ?", "super_admin", "active").First(&admin).Error; err != nil {
		return ""
	}
	return admin.ID
}

/**
 * lockActiveAdmin 锁定有资格接待会话或接手商品的管理员记录。
 * @param tx 当前 GORM 事务。
 * @param id 管理员业务 ID。
 * @param role 需要的管理员角色，空串允许两种角色。
 * @returns 管理员缺失、被禁用或数据库异常时返回错误。
 */
func lockActiveAdmin(tx *gorm.DB, id string, role string) error {
	query := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ? AND status = ?", id, "active")
	if role != "" {
		query = query.Where("role = ?", role)
	}
	var admin models.Admin
	if err := query.First(&admin).Error; errors.Is(err, gorm.ErrRecordNotFound) {
		return errors.New("请选择启用的管理员")
	} else {
		return err
	}
}
