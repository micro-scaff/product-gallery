/**
 * 隔离 Product Gallery 和 Flow Talk 的 HTTP 协议，并复用受限的换票会话。
 */
package services

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
)

type FlowTalkService struct {
	baseURL  string
	provider string
	client   http.Client
	lock     sync.Mutex
	sessions map[string]flowSession
}

type flowSession struct {
	Actor FlowActor
	Until time.Time
}

type FlowActor struct {
	User struct {
		ID int64 `json:"id"`
	} `json:"user"`
	Token string `json:"token"`
}

type FlowMessage struct {
	ID             int64          `json:"id"`
	ConversationID int64          `json:"conversation_id"`
	SenderID       int64          `json:"sender_id"`
	MessageType    string         `json:"message_type"`
	Content        map[string]any `json:"content"`
	Status         string         `json:"status"`
	SentAt         string         `json:"sent_at"`
}

type FlowMessagePage struct {
	Items        []FlowMessage `json:"items"`
	NextBeforeID int64         `json:"next_before_id"`
	HasMore      bool          `json:"has_more"`
}

/**
 * NewFlowTalkService 创建连接到项目配置指向的 Flow Talk 服务的客户端。
 * @param baseURL 服务 API 的基础地址。
 * @param provider 本地联调使用的外部身份 provider。
 * @returns 有独立超时和短期换票缓存的客户端。
 */
func NewFlowTalkService(baseURL string, provider string) *FlowTalkService {
	return &FlowTalkService{baseURL: strings.TrimRight(baseURL, "/"), provider: provider, client: http.Client{Timeout: 5 * time.Second}, sessions: make(map[string]flowSession)}
}

/**
 * Login 兑换 Flow Talk 凭证并短期复用，避免轮询持续请求换票。
 * @param ctx 当前业务请求的上下文。
 * @param accessToken Product Gallery 签发的外部身份凭证。
 * @returns Flow Talk 身份，或依赖暂不可用错误。
 */
func (s *FlowTalkService) Login(ctx context.Context, accessToken string) (FlowActor, error) {
	s.lock.Lock()
	defer s.lock.Unlock()
	current, exists := s.sessions[accessToken]
	if exists && time.Now().Before(current.Until) {
		return current.Actor, nil
	}
	actor, err := requestFlowTalk[FlowActor](ctx, s, http.MethodPost, "/api/auth/external", "", map[string]any{"provider": s.provider, "access_token": accessToken})
	if err != nil || actor.Token == "" || actor.User.ID <= 0 {
		return FlowActor{}, errors.New("聊天身份暂时无法连接，请稍后重试")
	}
	now := time.Now()
	for key, value := range s.sessions {
		if !now.Before(value.Until) {
			delete(s.sessions, key)
		}
	}
	s.sessions[accessToken] = flowSession{Actor: actor, Until: now.Add(2 * time.Minute)}
	return actor, nil
}

/**
 * CreateConsultation 以业务会话 ID 幂等创建独立的商品咨询会话。
 * @param ctx 当前业务请求上下文。
 * @param owner Flow Talk 会话维护账号凭证。
 * @param id Product Gallery 会话 ID。
 * @param title 咨询关联的商品标题。
 * @param members 允许访问会话的外部成员。
 * @returns Flow Talk 会话 ID 和请求错误。
 */
func (s *FlowTalkService) CreateConsultation(ctx context.Context, owner FlowActor, id string, title string, members ...int64) (int64, error) {
	result, err := requestFlowTalk[struct {
		ID int64 `json:"id"`
	}](ctx, s, http.MethodPost, "/api/conversations/groups", owner.Token, map[string]any{
		"request_id": id, "title": title, "member_ids": members,
	})
	if err == nil && result.ID <= 0 {
		err = errors.New("未取得聊天会话 ID")
	}
	return result.ID, err
}

/**
 * Messages 拉取某个外部成员可访问的最近消息。
 * @param ctx 当前业务请求上下文。
 * @param actor 当前外部成员。
 * @param id Flow Talk 会话 ID。
 * @param beforeID 只读取此消息之前的历史，零表示从最新开始。
 * @returns 消息分页与依赖错误。
 */
func (s *FlowTalkService) Messages(ctx context.Context, actor FlowActor, id int64, beforeID int64) (FlowMessagePage, error) {
	result, err := requestFlowTalk[FlowMessagePage](ctx, s, http.MethodPost, "/api/conversations/messages/list", actor.Token, map[string]any{
		"conversation_id": id, "limit": 50, "before_id": beforeID,
	})
	if result.Items == nil {
		result.Items = []FlowMessage{}
	}
	return result, err
}

/**
 * SendText 将经过业务规则校验的消息写入 Flow Talk。
 * @param ctx 当前业务请求上下文。
 * @param actor 实际发送消息的外部成员。
 * @param id Flow Talk 会话 ID。
 * @param requestID 支持重复提交的客户端消息 ID。
 * @param content 用户输入的纯文本内容。
 * @returns 实际持久化的 Flow Talk 消息和请求错误。
 */
func (s *FlowTalkService) SendText(ctx context.Context, actor FlowActor, id int64, requestID string, content string) (FlowMessage, error) {
	message, err := requestFlowTalk[FlowMessage](ctx, s, http.MethodPost, "/api/conversations/messages", actor.Token, map[string]any{
		"conversation_id": id, "client_msg_id": requestID, "message_type": "text", "content": map[string]string{"text": content},
	})
	if err == nil && (message.ID <= 0 || message.ConversationID != id) {
		err = errors.New("聊天服务未返回已发送的消息")
	}
	return message, err
}

/**
 * MarkRead 更新 Flow Talk 中当前接待者的阅读游标。
 * @param ctx 当前业务请求上下文。
 * @param actor 当前外部成员。
 * @param id Flow Talk 会话 ID。
 * @param messageID 最后一条实际读到的消息 ID。
 * @returns 外部读状态更新错误。
 */
func (s *FlowTalkService) MarkRead(ctx context.Context, actor FlowActor, id int64, messageID int64) error {
	_, err := requestFlowTalk[json.RawMessage](ctx, s, http.MethodPost, "/api/conversations/read", actor.Token, map[string]any{
		"conversation_id": id, "last_read_message_id": messageID,
	})
	return err
}

/**
 * ChangeMember 添加或移除商品咨询的外部接待成员。
 * @param ctx 当前业务请求上下文。
 * @param owner Flow Talk 会话维护账号。
 * @param id Flow Talk 会话 ID。
 * @param member 需要添加或移除的外部用户 ID。
 * @param add 为真时添加成员，否则移除。
 * @returns 外部成员关系同步错误。
 */
func (s *FlowTalkService) ChangeMember(ctx context.Context, owner FlowActor, id int64, member int64, add bool) error {
	method := http.MethodDelete
	payload := map[string]any{"conversation_id": id, "user_id": member}
	if add {
		method = http.MethodPost
		payload = map[string]any{"conversation_id": id, "user_ids": []int64{member}}
	}
	_, err := requestFlowTalk[json.RawMessage](ctx, s, method, "/api/conversations/members", owner.Token, payload)
	return err
}

/**
 * requestFlowTalk 处理外部请求的序列化、超时和响应包裹。
 * @param ctx 当前业务请求上下文。
 * @param service Flow Talk 服务客户端。
 * @param method HTTP 请求方法。
 * @param path Flow Talk API 相对路径。
 * @param token Flow Talk JWT，匿名换票时为空。
 * @param payload 下游请求体。
 * @returns 解码后的业务字段与外部依赖错误。
 */
func requestFlowTalk[T any](ctx context.Context, service *FlowTalkService, method string, path string, token string, payload any) (T, error) {
	var envelope struct {
		Code int `json:"code"`
		Data T   `json:"data"`
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return envelope.Data, err
	}
	request, err := http.NewRequestWithContext(ctx, method, service.baseURL+path, bytes.NewReader(body))
	if err != nil {
		return envelope.Data, err
	}
	request.Header.Set("Content-Type", "application/json")
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	response, err := service.client.Do(request)
	if err != nil {
		return envelope.Data, errors.New("聊天服务暂时无法连接，请稍后重试")
	}
	defer response.Body.Close()
	if err := json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(&envelope); err != nil || response.StatusCode < 200 || response.StatusCode >= 300 || envelope.Code < 200 || envelope.Code >= 300 {
		return envelope.Data, errors.New("聊天服务未能处理请求，请稍后重试")
	}
	return envelope.Data, nil
}
