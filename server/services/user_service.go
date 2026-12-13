/**
 * 处理用户资料、账号状态和设备咨询记录的关联。
 */
package services

import (
	"errors"
	"regexp"
	"strings"
	"time"

	"product-gallery/models"
	"product-gallery/utils"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type UserService struct {
	db *gorm.DB
}

// NewUserService receives the shared GORM connection.
func NewUserService(db *gorm.DB) *UserService {
	return &UserService{db: db}
}

/**
 * List 按业务 ID、手机号和账号状态查询用户分页。
 * @param keyword 用户 ID 或手机号片段。
 * @param status 状态过滤，空串返回任意状态。
 * @param pageSize 每页记录数。
 * @param offset 跳过的记录数。
 * @returns 用户、分页总数和错误。
 */
func (s *UserService) List(keyword string, status string, pageSize int, offset int) ([]models.User, int64, error) {
	users := make([]models.User, 0)
	var total int64
	query := s.db.Model(&models.User{})
	if keyword != "" {
		like := "%" + keyword + "%"
		query = query.Where("id LIKE ? OR phone LIKE ?", like, like)
	}
	if status != "" {
		query = query.Where("status = ?", status)
	}
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	err := query.Order("created_at desc").Limit(pageSize).Offset(offset).Find(&users).Error
	return users, total, err
}

// Find loads a C-end user by Product Gallery ID.
func (s *UserService) Find(id string) (models.User, error) {
	var user models.User
	err := s.db.First(&user, "id = ?", id).Error
	return user, err
}

// CreateIfMissing is useful for flows that first identify a phone number and
// then need a local account without duplicating users.
func (s *UserService) CreateIfMissing(phone string, password string) (models.User, error) {
	var user models.User
	err := s.db.Where("phone = ?", phone).First(&user).Error
	if err == nil {
		return user, nil
	}
	user = models.User{
		ID:       utils.NewID("usr"),
		Phone:    phone,
		Password: password,
		Status:   "active",
	}
	return user, s.db.Create(&user).Error
}

/**
 * UpdateStatus 将 C 端账号设为启用或禁用。
 * @param id 用户业务 ID。
 * @param status 目标账号状态。
 * @returns 状态不受支持、用户不存在或数据库异常时的错误。
 */
func (s *UserService) UpdateStatus(id string, status string) error {
	if status != "active" && status != "disabled" {
		return errors.New("账号状态不正确")
	}
	return checkUserUpdate(s.db.Model(&models.User{}).Where("id = ?", id).Update("status", status))
}

/**
 * ResetPassword 保存通过后台提交的新密码。
 * @param id 用户业务 ID。
 * @param password 新密码。
 * @returns 用户不存在或数据库异常时的错误。
 */
func (s *UserService) ResetPassword(id string, password string) error {
	return checkUserUpdate(s.db.Model(&models.User{}).Where("id = ?", id).Update("password", password))
}

/**
 * UpdateProfile 更新用户实际提交的手机号或头像，避免覆盖并发账号变更。
 * @param id 用户业务 ID。
 * @param phone 新手机号码，空串时保持原数据。
 * @param avatarURL 新头像静态路径，空串时保持原数据。
 * @returns 最新用户资料、手机号是否改变，以及校验或数据库错误。
 */
func (s *UserService) UpdateProfile(id string, phone string, avatarURL string) (models.User, bool, error) {
	if phone != "" && !validPhone.MatchString(phone) {
		return models.User{}, false, errors.New("请输入正确的手机号")
	}
	if avatarURL != "" && !strings.HasPrefix(avatarURL, "/static/avatar/") {
		return models.User{}, false, errors.New("请上传图片后再设置头像")
	}
	var user models.User
	var changedPhone bool
	err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&user, "id = ? AND status = ?", id, "active").Error; err != nil {
			return err
		}
		updates := make(map[string]any, 2)
		if phone != "" && phone != user.Phone {
			updates["phone"] = phone
			changedPhone = true
		}
		if avatarURL != "" && avatarURL != user.AvatarURL {
			updates["avatar_url"] = avatarURL
		}
		if len(updates) == 0 {
			return nil
		}
		if err := tx.Model(&user).Updates(updates).Error; err != nil {
			return err
		}
		return nil
	})
	return user, changedPhone, err
}

var validPhone = regexp.MustCompile(`^1[3-9][0-9]{9}$`)

/**
 * ChangePassword 在同一次更新中检查旧密码和账号状态。
 * @param id 用户业务 ID。
 * @param current 当前密码。
 * @param next 新密码。
 * @returns 用户状态、旧密码错误或数据库写入错误。
 */
func (s *UserService) ChangePassword(id string, current string, next string) error {
	return checkUserUpdate(s.db.Model(&models.User{}).Where("id = ? AND status = ? AND BINARY password = ?", id, "active", current).Update("password", next))
}

/**
 * TouchVisitor 保存设备访问记录并事务性关联允许迁移的未结束咨询。
 * @param deviceFingerprint 浏览器提供的稳定匿名标识。
 * @param userID 已验证的业务账号 ID，匿名时传空。
 * @param requestID 用于审计身份冲突的请求 ID。
 * @returns 设备记录及数据库错误。
 */
func (s *UserService) TouchVisitor(deviceFingerprint string, userID string, requestID string) (models.VisitorDevice, error) {
	now := time.Now()
	var device models.VisitorDevice
	err := s.db.Transaction(func(tx *gorm.DB) error {
		candidate := models.VisitorDevice{ID: utils.NewID("dev"), DeviceFingerprint: deviceFingerprint, FirstSeenAt: now, LastSeenAt: now}
		if err := tx.Clauses(clause.OnConflict{DoUpdates: clause.AssignmentColumns([]string{"last_seen_at"})}).Create(&candidate).Error; err != nil {
			return err
		}
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&device, "device_fingerprint = ?", deviceFingerprint).Error; err != nil {
			return err
		}
		if userID == "" {
			return nil
		}
		if device.UserID != "" && device.UserID != userID {
			return tx.Create(&models.AuditLog{ID: utils.NewID("aud"), ActorType: "user", ActorID: userID, Action: "visitor_merge_conflict", TargetType: "visitor_device", TargetID: device.ID, Result: "failed", RequestID: requestID}).Error
		}
		var chats []models.ChatBinding
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Find(&chats, "visitor_device_id IN ? AND user_id = '' AND status <> ?", []string{deviceFingerprint, device.ID}, "closed").Error; err != nil {
			return err
		}
		for _, chat := range chats {
			var existing int64
			if err := tx.Model(&models.ChatBinding{}).Where("product_id = ? AND user_id = ? AND status = ?", chat.ProductID, userID, "open").Count(&existing).Error; err != nil {
				return err
			}
			changes := map[string]any{"user_id": userID, "use_visitor_actor": true}
			if existing > 0 {
				changes["status"] = "readonly"
			}
			if err := tx.Model(&chat).Updates(changes).Error; err != nil {
				return err
			}
		}
		if device.UserID == userID {
			return nil
		}
		device.UserID = userID
		return tx.Model(&device).Update("user_id", userID).Error
	})
	return device, err
}

/**
 * checkUserUpdate 将零条修改转成明确的业务错误。
 * @param result GORM 更新结果。
 * @returns 更新错误，或者用户和提交条件均匹配时返回空。
 */
func checkUserUpdate(result *gorm.DB) error {
	if result.Error == nil && result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return result.Error
}
