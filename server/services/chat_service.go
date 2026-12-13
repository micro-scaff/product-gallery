/**
 * 保存咨询的商品、发起身份和接待关系。
 */
package services

import (
	"errors"
	"strconv"
	"time"

	"product-gallery/models"
	"product-gallery/utils"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ChatService struct {
	db           *gorm.DB
	adminService *AdminService
}

/**
 * NewChatService 创建咨询业务服务。
 * @param db 项目数据库连接。
 * @param adminService 可查询默认接待方的管理员服务。
 * @returns 咨询业务服务实例。
 */
func NewChatService(db *gorm.DB, adminService *AdminService) *ChatService {
	return &ChatService{db: db, adminService: adminService}
}

/**
 * List 查询管理端可见的会话，按最近活动排序。
 * @param receiverID 普通管理员业务 ID，超级管理员传空。
 * @param pageSize 每页记录数。
 * @param offset 跳过的记录数。
 * @returns 会话和总条数，以及数据库错误。
 */
func (s *ChatService) List(receiverID string, pageSize int, offset int) ([]models.ChatBinding, int64, error) {
	chats := make([]models.ChatBinding, 0)
	var total int64
	query := s.db.Model(&models.ChatBinding{})
	if receiverID != "" {
		query = query.Where("receiver_admin_id = ?", receiverID)
	}
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	err := query.Order("last_message_at desc, id asc").Limit(pageSize).Offset(offset).Find(&chats).Error
	return chats, total, err
}

/**
 * FindAdmin 按接待权限加载单个会话。
 * @param id Product Gallery 会话 ID。
 * @param receiverID 普通管理员业务 ID，超级管理员传空。
 * @returns 可见会话及查询错误。
 */
func (s *ChatService) FindAdmin(id string, receiverID string) (models.ChatBinding, error) {
	query := s.db
	if receiverID != "" {
		query = query.Where("receiver_admin_id = ?", receiverID)
	}
	var chat models.ChatBinding
	err := query.First(&chat, "id = ?", id).Error
	return chat, err
}

/**
 * FindClient 从当前用户或匿名设备的可见范围读取会话。
 * @param id Product Gallery 会话 ID。
 * @param visitorID 匿名设备标识。
 * @param userID 登录后的业务用户 ID。
 * @returns 归属于当前来访者的会话及查询错误。
 */
func (s *ChatService) FindClient(id string, visitorID string, userID string) (models.ChatBinding, error) {
	var chat models.ChatBinding
	err := ownedChats(s.db, visitorID, userID).First(&chat, "id = ?", id).Error
	return chat, err
}

/**
 * CreateOrReuse 对同一接待身份与商品复用未结束的会话，锁定商品以串行化创建。
 * @param product 当前咨询的可见商品。
 * @param visitorID 匿名设备标识。
 * @param userID 登录后的业务用户 ID。
 * @returns 业务会话及选择接待方、查询或写入错误。
 */
func (s *ChatService) CreateOrReuse(product models.Product, visitorID string, userID string) (models.ChatBinding, error) {
	if visitorID == "" && userID == "" {
		return models.ChatBinding{}, errors.New("请提供当前设备或用户身份")
	}
	var chat models.ChatBinding
	err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&product, "id = ? AND status = ?", product.ID, "published").Error; err != nil {
			return err
		}
		var policy models.SystemSetting
		if err := tx.First(&policy, "`key` = ?", "chat.global_policy").Error; err != nil {
			return err
		}
		if policy.Value != "enabled" || product.ChatPolicy == "disabled" {
			return errors.New("该商品已暂停咨询")
		}
		query := ownedChats(tx.Where("product_id = ? AND status = ?", product.ID, "open"), visitorID, userID)
		if err := query.First(&chat).Error; !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		receiver := product.OwnerAdminID
		if receiver != "" {
			var owner models.Admin
			if err := tx.First(&owner, "id = ? AND status = ?", receiver, "active").Error; err != nil {
				if !errors.Is(err, gorm.ErrRecordNotFound) {
					return err
				}
				receiver = ""
			}
		}
		if receiver == "" {
			receiver = s.adminService.SuperAdminID()
		}
		if receiver == "" {
			return errors.New("暂无可用的咨询接待方")
		}
		if userID != "" {
			visitorID = ""
		}
		id := utils.NewID("cht")
		chat = models.ChatBinding{
			ID: id, ProductID: product.ID, ProductTitleSnapshot: product.Title, VisitorDeviceID: visitorID,
			UserID: userID, ReceiverAdminID: receiver, FlowTalkConversationID: "pending_" + id,
			Status: "open", LastMessageAt: time.Now(),
		}
		return tx.Create(&chat).Error
	})
	return chat, err
}

/**
 * Transfer 在锁定会话后更新接待方，调用方可同步外部群成员关系。
 * @param id Product Gallery 会话 ID。
 * @param receiverID 新接待管理员 ID。
 * @param syncMembers 在提交接待方前同步外部关系的函数。
 * @returns 接待方无效、同步失败或数据库错误。
 */
func (s *ChatService) Transfer(id string, receiverID string, syncMembers func(models.ChatBinding, string) error) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := lockActiveAdmin(tx, receiverID, ""); err != nil {
			return err
		}
		var chat models.ChatBinding
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&chat, "id = ?", id).Error; err != nil {
			return err
		}
		if chat.ReceiverAdminID == receiverID {
			return nil
		}
		if err := syncMembers(chat, receiverID); err != nil {
			return err
		}
		return tx.Model(&chat).Update("receiver_admin_id", receiverID).Error
	})
}

/**
 * EnsureFlowConversation 串行初始化真实会话，防止和管理端交接接待人发生交叉。
 * @param id Product Gallery 会话 ID。
 * @param create 使用最新会话信息幂等创建外部会话的函数。
 * @returns 当前外部会话 ID 与初始化错误。
 */
func (s *ChatService) EnsureFlowConversation(id string, create func(models.ChatBinding) (int64, error)) (int64, error) {
	var conversationID int64
	err := s.db.Transaction(func(tx *gorm.DB) error {
		var chat models.ChatBinding
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&chat, "id = ?", id).Error; err != nil {
			return err
		}
		if chat.Status != "open" {
			return errors.New("该会话暂不能发送新消息")
		}
		if existing, err := strconv.ParseInt(chat.FlowTalkConversationID, 10, 64); err == nil && existing > 0 {
			conversationID = existing
			return nil
		}
		created, err := create(chat)
		if err != nil {
			return err
		}
		conversationID = created
		return tx.Model(&chat).Updates(map[string]any{
			"flow_talk_conversation_id": strconv.FormatInt(created, 10), "flow_talk_group": true,
		}).Error
	})
	return conversationID, err
}

/**
 * RecordMessage 更新会话活动时间，用于管理端排序。
 * @param id Product Gallery 会话 ID。
 * @param senderType 消息发送方类型 user 或 admin。
 * @param message Flow Talk 已确认的消息，用 ID 去重并保存预览。
 * @param preview 当前已发送的文本摘要。
 * @returns 写入失败时返回错误。
 */
func (s *ChatService) RecordMessage(id string, senderType string, message FlowMessage, preview string) error {
	sentAt, err := time.Parse(time.RFC3339Nano, message.SentAt)
	if err != nil {
		sentAt = time.Now()
	}
	updates := map[string]any{"last_message_at": sentAt, "last_message_id": message.ID, "last_message_preview": preview}
	if senderType == "user" {
		updates["unread_count"] = gorm.Expr("unread_count + 1")
	}
	return s.db.Model(&models.ChatBinding{}).Where("id = ? AND last_message_id < ?", id, message.ID).Updates(updates).Error
}

/**
 * ClearUnread 清除打开会话前所见的未读消息数量，保留并发到达的消息。
 * @param chat 打开会话时取得的业务记录。
 * @param lastReadMessageID 客户端已经读过的最大消息 ID。
 * @returns 数据库错误。
 */
func (s *ChatService) ClearUnread(chat models.ChatBinding, lastReadMessageID int64) error {
	changes := map[string]any{"unread_count": 0, "last_read_message_id": gorm.Expr("GREATEST(last_read_message_id, ?)", lastReadMessageID)}
	return s.db.Model(&models.ChatBinding{}).Where("id = ? AND last_message_id <= ?", chat.ID, lastReadMessageID).Updates(changes).Error
}

/**
 * ownedChats 按登录用户或未迁移的游客身份约束会话查询。
 * @param query 当前可继续附加条件的 GORM 查询。
 * @param visitorID 匿名设备标识。
 * @param userID 已登录用户业务 ID。
 * @returns 带身份归属约束的查询。
 */
func ownedChats(query *gorm.DB, visitorID string, userID string) *gorm.DB {
	if userID != "" {
		return query.Where("user_id = ?", userID)
	}
	return query.Where("visitor_device_id = ? AND user_id = ''", visitorID)
}
