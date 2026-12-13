/**
 * 处理商品咨询、会话归属以及 Flow Talk 消息请求。
 */
package controllers

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"product-gallery/models"
	"product-gallery/services"
	"product-gallery/utils"

	"github.com/gin-gonic/gin"
)

type ChatController struct {
	app  *AppContext
	flow *services.FlowTalkService
}

type clientMessageRequest struct {
	VisitorDeviceID string `json:"visitor_device_id"`
	Text            string `json:"text"`
	ClientMessageID string `json:"client_msg_id"`
}

/**
 * NewChatController 装配业务会话和外部聊天服务。
 * @param app 应用依赖和配置。
 * @returns 咨询控制器。
 */
func NewChatController(app *AppContext) *ChatController {
	return &ChatController{app: app, flow: services.NewFlowTalkService(app.Config.FlowTalk.BaseURL, app.Config.FlowTalk.Provider)}
}

/**
 * List 返回当前管理员可见的咨询会话。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) List(c *gin.Context) {
	page, pageSize, offset := utils.Pagination(c)
	items, total, err := ctl.app.Chats.List(adminOwnership(c), pageSize, offset)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "CHAT_LIST_FAILED", "暂时无法查询咨询")
		return
	}
	utils.OK(c, utils.Page{Items: items, Total: total, Page: page, PageSize: pageSize})
}

/**
 * AdminDetail 返回当前管理员可见的业务关联。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) AdminDetail(c *gin.Context) {
	if chat, ok := ctl.adminChat(c); ok {
		utils.OK(c, chat)
	}
}

/**
 * ClientDetail 返回当前游客或用户自己的业务关联。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) ClientDetail(c *gin.Context) {
	if chat, ok := ctl.clientChat(c); ok {
		utils.OK(c, chat)
	}
}

/**
 * CreateForProduct 创建或复用启用咨询商品的业务会话。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) CreateForProduct(c *gin.Context) {
	var request clientMessageRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "请求参数格式不正确")
		return
	}
	if chat, ok := ctl.productChat(c, request.VisitorDeviceID); ok {
		utils.OK(c, chat)
	}
}

/**
 * SendForProduct 通过应用业务会话发送游客或登录用户的咨询消息。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) SendForProduct(c *gin.Context) {
	request, ok := parseChatText(c)
	if !ok {
		return
	}
	chat, ok := ctl.productChat(c, request.VisitorDeviceID)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	actor, err := ctl.flow.Login(ctx, clientAccessToken(chat))
	if err != nil {
		ctl.flowFailure(c, err)
		return
	}
	id, err := ctl.ensureConversation(ctx, chat, actor)
	if err != nil {
		ctl.flowFailure(c, err)
		return
	}
	message, err := ctl.flow.SendText(ctx, actor, id, request.ClientMessageID, request.Text)
	if err != nil {
		ctl.flowFailure(c, err)
		return
	}
	chat.FlowTalkConversationID = strconv.FormatInt(id, 10)
	chat.LastMessageAt = time.Now()
	ctl.recordActivity(chat.ID, "user", message, request.Text)
	utils.OK(c, gin.H{"chat": chat, "message": message, "flow_talk_conversation_id": chat.FlowTalkConversationID})
}

/**
 * SendAdminMessage 回复管理员当前可见的咨询，并执行聊天开关校验。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) SendAdminMessage(c *gin.Context) {
	request, ok := parseChatText(c)
	if !ok {
		return
	}
	chat, ok := ctl.adminChat(c)
	if !ok {
		return
	}
	if !ctl.canSend(chat) {
		utils.Fail(c, http.StatusConflict, "CHAT_READ_ONLY", "该会话暂不能发送新消息，仍可浏览历史")
		return
	}
	id := conversationID(chat)
	if id == 0 {
		utils.Fail(c, http.StatusConflict, "CHAT_NOT_STARTED", "请等待访客发来第一条消息")
		return
	}
	ctx := c.Request.Context()
	actor, err := ctl.flow.Login(ctx, adminAccessToken(chat.ReceiverAdminID))
	if err != nil {
		ctl.flowFailure(c, err)
		return
	}
	message, err := ctl.flow.SendText(ctx, actor, id, request.ClientMessageID, request.Text)
	if err != nil {
		ctl.flowFailure(c, err)
		return
	}
	ctl.recordActivity(chat.ID, "admin", message, request.Text)
	utils.OK(c, message)
}

/**
 * AdminMessages 查询管理员可见会话的最近历史消息。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) AdminMessages(c *gin.Context) {
	if chat, ok := ctl.adminChat(c); ok {
		ctl.messages(c, chat, adminAccessToken(chat.ReceiverAdminID))
	}
}

/**
 * ClientMessages 查询浏览器来访身份可以访问的最近消息。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) ClientMessages(c *gin.Context) {
	if chat, ok := ctl.clientChat(c); ok {
		ctl.messages(c, chat, clientAccessToken(chat))
	}
}

/**
 * Transfer 将咨询交接给已启用的管理员并调整外部会话成员。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) Transfer(c *gin.Context) {
	var request struct {
		ReceiverAdminID string `json:"receiver_admin_id"`
	}
	if err := c.ShouldBindJSON(&request); err != nil || request.ReceiverAdminID == "" {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "接待管理员不能为空")
		return
	}
	err := ctl.app.Chats.Transfer(c.Param("id"), request.ReceiverAdminID, func(chat models.ChatBinding, receiver string) error {
		return ctl.changeReceiver(c.Request.Context(), chat, receiver)
	})
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "CHAT_TRANSFER_FAILED", err.Error())
		return
	}
	utils.OK(c, gin.H{"ok": true})
}

/**
 * MarkRead 更新接待方已读游标和后台未读状态。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ChatController) MarkRead(c *gin.Context) {
	chat, ok := ctl.adminChat(c)
	if !ok {
		return
	}
	var request struct {
		LastReadMessageID int64 `json:"last_read_message_id"`
	}
	_ = c.ShouldBindJSON(&request)
	if id := conversationID(chat); id > 0 && request.LastReadMessageID > 0 {
		ctx := c.Request.Context()
		actor, err := ctl.flow.Login(ctx, adminAccessToken(chat.ReceiverAdminID))
		if err == nil {
			err = ctl.flow.MarkRead(ctx, actor, id, request.LastReadMessageID)
		}
		if err != nil {
			ctl.flowFailure(c, err)
			return
		}
	}
	if err := ctl.app.Chats.ClearUnread(chat, request.LastReadMessageID); err != nil {
		utils.Fail(c, http.StatusInternalServerError, "CHAT_READ_FAILED", "暂时无法更新已读状态")
		return
	}
	utils.OK(c, gin.H{"ok": true})
}

/**
 * productChat 加载已上架商品并准备当前来访者的咨询会话。
 * @param c 当前 Gin 请求上下文。
 * @param deviceID 匿名设备标识。
 * @returns 可写会话和是否已通过校验。
 */
func (ctl *ChatController) productChat(c *gin.Context, deviceID string) (models.ChatBinding, bool) {
	visitorID, userID, ok := ctl.clientIdentity(c, deviceID)
	if !ok {
		return models.ChatBinding{}, false
	}
	product, err := ctl.app.Products.Find(c.Param("id"), false, "")
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "PRODUCT_NOT_FOUND", "商品不存在或已下架")
		return models.ChatBinding{}, false
	}
	if !ctl.app.Settings.ChatAvailable(product) {
		utils.Fail(c, http.StatusConflict, "CHAT_READ_ONLY", "该商品暂不可咨询")
		return models.ChatBinding{}, false
	}
	chat, err := ctl.app.Chats.CreateOrReuse(product, visitorID, userID)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "CHAT_CREATE_FAILED", "暂时无法创建咨询会话，请重试")
		return models.ChatBinding{}, false
	}
	return chat, true
}

/**
 * adminChat 加载当前管理员有权使用的会话。
 * @param c 当前 Gin 请求上下文。
 * @returns 业务会话，以及是否可访问。
 */
func (ctl *ChatController) adminChat(c *gin.Context) (models.ChatBinding, bool) {
	chat, err := ctl.app.Chats.FindAdmin(c.Param("id"), adminOwnership(c))
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "CHAT_NOT_FOUND", "会话不存在或无权访问")
	}
	return chat, err == nil
}

/**
 * clientChat 按用户会话或匿名标识查询自己的咨询。
 * @param c 当前 Gin 请求上下文。
 * @returns 业务会话，以及是否可以访问。
 */
func (ctl *ChatController) clientChat(c *gin.Context) (models.ChatBinding, bool) {
	visitorID, userID, ok := ctl.clientIdentity(c, c.Query("visitor_device_id"))
	if !ok {
		return models.ChatBinding{}, false
	}
	chat, err := ctl.app.Chats.FindClient(c.Param("id"), visitorID, userID)
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "CHAT_NOT_FOUND", "会话不存在或无权访问")
	}
	return chat, err == nil
}

/**
 * clientIdentity 从已登录用户或经过格式校验的匿名设备确定咨询身份。
 * @param c 当前 Gin 请求上下文。
 * @param deviceID 请求中的匿名设备标识。
 * @returns 设备标识、已登录用户名下的业务 ID，以及是否通过校验。
 */
func (ctl *ChatController) clientIdentity(c *gin.Context, deviceID string) (string, string, bool) {
	if bearerToken(c) != "" {
		session, ok := NewAuthController(ctl.app).sessionFromHeader(c)
		if !ok || session.ActorType != "user" {
			utils.Fail(c, http.StatusUnauthorized, "UNAUTHORIZED", "登录已失效，请重新登录")
			return "", "", false
		}
		return "", session.ActorID, true
	}
	if !validVisitorDevice(deviceID) {
		utils.Fail(c, http.StatusBadRequest, "VISITOR_REQUIRED", "缺少有效的当前设备标识")
		return "", "", false
	}
	return deviceID, "", true
}

/**
 * messages 查询外部消息并向前端提供用于区分消息方向的身份 ID。
 * @param c 当前 Gin 请求上下文。
 * @param chat 已验证归属的业务会话。
 * @param accessToken 当前读消息人的外部身份凭证。
 */
func (ctl *ChatController) messages(c *gin.Context, chat models.ChatBinding, accessToken string) {
	var response struct {
		services.FlowMessagePage
		ActorID int64 `json:"actor_id"`
		CanSend bool  `json:"can_send"`
	}
	response.Items = []services.FlowMessage{}
	response.CanSend = ctl.canSend(chat)
	id := conversationID(chat)
	if id == 0 {
		utils.OK(c, response)
		return
	}
	ctx := c.Request.Context()
	actor, err := ctl.flow.Login(ctx, accessToken)
	if err != nil {
		ctl.flowFailure(c, err)
		return
	}
	beforeID, _ := strconv.ParseInt(c.Query("before_id"), 10, 64)
	response.FlowMessagePage, err = ctl.flow.Messages(ctx, actor, id, max(beforeID, 0))
	if err != nil {
		ctl.flowFailure(c, err)
		return
	}
	response.ActorID = actor.User.ID
	utils.OK(c, response)
}

/**
 * canSend 判断会话状态和商品总开关是否允许发送消息。
 * @param chat 需要核对的咨询业务会话。
 * @returns 会话仍开放且商品咨询开启时返回真。
 */
func (ctl *ChatController) canSend(chat models.ChatBinding) bool {
	if chat.Status != "open" {
		return false
	}
	product, err := ctl.app.Products.FindForHistory(chat.ProductID)
	return err == nil && ctl.app.Settings.ChatAvailable(product)
}

/**
 * ensureConversation 复用已有外部会话，首次发言时按业务会话 ID 创建。
 * @param ctx 当前业务请求上下文。
 * @param chat 已验证且可发送的业务会话。
 * @param client 当前来访者的 Flow Talk 身份。
 * @returns 真实外部会话 ID 或初始化失败错误。
 */
func (ctl *ChatController) ensureConversation(ctx context.Context, chat models.ChatBinding, client services.FlowActor) (int64, error) {
	if id := conversationID(chat); id > 0 {
		return id, nil
	}
	return ctl.app.Chats.EnsureFlowConversation(chat.ID, func(current models.ChatBinding) (int64, error) {
		owner, err := ctl.flow.Login(ctx, ctl.app.Config.FlowTalk.DemoPeerAccessToken)
		if err != nil {
			return 0, err
		}
		receiver, err := ctl.flow.Login(ctx, adminAccessToken(current.ReceiverAdminID))
		if err != nil {
			return 0, err
		}
		title := string([]rune(current.ProductTitleSnapshot)[:min(60, utf8.RuneCountInString(current.ProductTitleSnapshot))])
		return ctl.flow.CreateConsultation(ctx, owner, current.ID, title, client.User.ID, receiver.User.ID)
	})
}

/**
 * changeReceiver 同步已建立咨询会话的接待成员。
 * @param ctx 当前业务请求上下文。
 * @param chat 交接前的业务会话。
 * @param nextAdminID 新管理员 ID。
 * @returns 外部依赖或旧式单聊无法转交时的明确错误。
 */
func (ctl *ChatController) changeReceiver(ctx context.Context, chat models.ChatBinding, nextAdminID string) error {
	id := conversationID(chat)
	if id == 0 {
		return nil
	}
	if !chat.FlowTalkGroup {
		return errors.New("旧版单聊可继续查看历史，需要迁移后才可转交")
	}
	owner, err := ctl.flow.Login(ctx, ctl.app.Config.FlowTalk.DemoPeerAccessToken)
	if err != nil {
		return err
	}
	next, err := ctl.flow.Login(ctx, adminAccessToken(nextAdminID))
	if err != nil {
		return err
	}
	previous, err := ctl.flow.Login(ctx, adminAccessToken(chat.ReceiverAdminID))
	if err != nil {
		return err
	}
	if err := ctl.flow.ChangeMember(ctx, owner, id, next.User.ID, true); err != nil {
		return err
	}
	if err := ctl.flow.ChangeMember(ctx, owner, id, previous.User.ID, false); err != nil {
		_ = ctl.flow.ChangeMember(ctx, owner, id, next.User.ID, false)
		return err
	}
	return nil
}

/**
 * flowFailure 报告外部服务错误，保留可用于排查的后端日志。
 * @param c 当前 Gin 请求上下文。
 * @param err HTTP 请求或业务持久化错误。
 */
func (ctl *ChatController) flowFailure(c *gin.Context, err error) {
	log.Printf("咨询依赖失败 request_id=%s: %v", c.GetString("request_id"), err)
	utils.Fail(c, http.StatusBadGateway, "FLOW_TALK_UNAVAILABLE", "聊天服务暂时无法连接，请稍后重试")
}

/**
 * recordActivity 尝试更新前台会话列表排序，消息已发送时仅记录活动更新错误。
 * @param chatID Product Gallery 会话 ID。
 * @param senderType 发送者是用户或管理员。
 * @param message Flow Talk 已写入的消息。
 * @param content 发送的纯文本内容。
 */
func (ctl *ChatController) recordActivity(chatID string, senderType string, message services.FlowMessage, content string) {
	if text, ok := message.Content["text"].(string); ok {
		content = text
	}
	preview := string([]rune(content)[:min(160, utf8.RuneCountInString(content))])
	if err := ctl.app.Chats.RecordMessage(chatID, senderType, message, preview); err != nil {
		log.Printf("消息已发送但更新咨询时间失败 chat_id=%s: %v", chatID, err)
	}
}

/**
 * parseChatText 解析并限制咨询消息内容和重试 ID。
 * @param c 当前 Gin 请求上下文。
 * @returns 解析后的请求和是否有效。
 */
func parseChatText(c *gin.Context) (clientMessageRequest, bool) {
	var request clientMessageRequest
	if err := c.ShouldBindJSON(&request); err != nil {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "请求参数格式不正确")
		return request, false
	}
	request.Text = strings.TrimSpace(request.Text)
	if request.Text == "" || utf8.RuneCountInString(request.Text) > 2000 {
		utils.Fail(c, http.StatusBadRequest, "INVALID_MESSAGE", "消息须为 1 至 2000 个字符")
		return request, false
	}
	if request.ClientMessageID == "" || len(request.ClientMessageID) > 60 {
		request.ClientMessageID = utils.NewID("pg")
	}
	return request, true
}

/**
 * conversationID 解析已登记的真实外部会话 ID。
 * @param chat 业务会话。
 * @returns 会话数字 ID，尚未创建时返回零。
 */
func conversationID(chat models.ChatBinding) int64 {
	id, _ := strconv.ParseInt(chat.FlowTalkConversationID, 10, 64)
	return id
}

/**
 * clientAccessToken 生成当前业务会话对应的来访者身份映射。
 * @param chat 已验证归属的业务会话。
 * @returns 迁移会话保留原游客身份，其余使用当前业务身份。
 */
func clientAccessToken(chat models.ChatBinding) string {
	if chat.UserID == "" || chat.UseVisitorActor {
		return flowTalkVisitorAccessToken(chat.VisitorDeviceID)
	}
	return flowTalkAccessToken(services.Session{ActorID: chat.UserID, ActorType: "user"})
}

/**
 * adminAccessToken 生成当前接待管理员的稳定外部身份映射。
 * @param adminID 接待管理员业务 ID。
 * @returns Flow Talk 换票使用的外部身份凭证。
 */
func adminAccessToken(adminID string) string {
	return flowTalkAccessToken(services.Session{ActorID: adminID, ActorType: "admin"})
}
