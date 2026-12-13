/**
 * 读取和更新商品咨询总开关。
 */
package services

import (
	"errors"

	"product-gallery/models"

	"gorm.io/gorm"
)

type SettingService struct {
	db *gorm.DB
}

// NewSettingService receives the shared GORM connection.
func NewSettingService(db *gorm.DB) *SettingService {
	return &SettingService{db: db}
}

// ChatPolicy returns the global chat switch seeded during database startup.
func (s *SettingService) ChatPolicy() (models.SystemSetting, error) {
	var setting models.SystemSetting
	err := s.db.First(&setting, "`key` = ?", "chat.global_policy").Error
	return setting, err
}

/**
 * ChatAvailable 根据总开关和商品开关判断当前是否允许发送新消息。
 * @param product 咨询关联的商品记录。
 * @returns 商品已上架且两个开关均允许聊天时返回真，依赖故障时返回假。
 */
func (s *SettingService) ChatAvailable(product models.Product) bool {
	if product.Status != "published" || product.ChatPolicy == "disabled" {
		return false
	}
	setting, err := s.ChatPolicy()
	return err == nil && setting.Value == "enabled"
}

/**
 * UpdateChatPolicy 持久化经过校验的系统聊天开关。
 * @param value 支持 enabled 或 disabled。
 * @param updatedBy 操作管理员业务 ID。
 * @returns 新配置及校验或写入错误。
 */
func (s *SettingService) UpdateChatPolicy(value string, updatedBy string) (models.SystemSetting, error) {
	if value != "enabled" && value != "disabled" {
		return models.SystemSetting{}, errors.New("不支持该聊天开关状态")
	}
	setting := models.SystemSetting{
		Key:       "chat.global_policy",
		Value:     value,
		UpdatedBy: updatedBy,
	}
	err := s.db.Save(&setting).Error
	return setting, err
}
