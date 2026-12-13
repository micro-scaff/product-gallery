/**
 * 处理账号登录与本地业务会话生命周期。
 */
package services

import (
	"errors"
	"sync"
	"time"

	"product-gallery/models"
	"product-gallery/utils"

	"gorm.io/gorm"
)

// Session is a deliberately simple in-memory login session. It keeps the first
// stage readable and avoids bringing in heavyweight auth while the product is
// still local-only.
type Session struct {
	Token     string    `json:"token"`
	ActorID   string    `json:"actor_id"`
	ActorType string    `json:"actor_type"`
	Role      string    `json:"role"`
	ExpiresAt time.Time `json:"expires_at"`
}

// AuthService handles plaintext-password login and token lookup.
type AuthService struct {
	db       *gorm.DB
	mu       sync.RWMutex
	sessions map[string]Session
}

func NewAuthService(db *gorm.DB) *AuthService {
	return &AuthService{
		db:       db,
		sessions: make(map[string]Session),
	}
}

// AdminLogin compares plaintext credentials and returns a local session.
func (s *AuthService) AdminLogin(username string, password string) (Session, models.Admin, error) {
	var admin models.Admin
	if err := s.db.Where("username = ?", username).First(&admin).Error; err != nil {
		return Session{}, admin, errors.New("账号或密码错误")
	}
	if admin.Status != "active" || admin.Password != password {
		return Session{}, admin, errors.New("账号或密码错误")
	}
	session := s.newSession(admin.ID, "admin", admin.Role)
	return session, admin, nil
}

/**
 * UserLogin 校验当前用户密码并更新最近登录时间。
 * @param phone 登录手机号。
 * @param password 当前用户密码。
 * @returns 登录会话、用户资料和认证失败原因。
 */
func (s *AuthService) UserLogin(phone string, password string) (Session, models.User, error) {
	var user models.User
	if err := s.db.Where("phone = ?", phone).First(&user).Error; err != nil {
		return Session{}, user, errors.New("手机号或密码错误")
	}
	if user.Status != "active" || user.Password != password {
		return Session{}, user, errors.New("手机号或密码错误")
	}
	now := time.Now()
	updated := s.db.Model(&models.User{}).Where("id = ? AND status = ? AND BINARY password = ?", user.ID, "active", password).
		UpdateColumn("last_login_at", now)
	if updated.Error != nil {
		return Session{}, user, errors.New("暂时无法登录，请稍后重试")
	}
	if updated.RowsAffected == 0 {
		var current models.User
		if err := s.db.Select("id").First(&current, "id = ? AND status = ? AND BINARY password = ?", user.ID, "active", password).Error; err != nil {
			return Session{}, user, errors.New("手机号或密码错误")
		}
	}
	user.LastLoginAt = &now
	session := s.newSession(user.ID, "user", "user")
	return session, user, nil
}

// Logout removes a token from the in-memory session map.
func (s *AuthService) Logout(token string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.sessions, token)
}

/**
 * Find 核对会话有效期和账号状态，并读取管理员的当前角色。
 * @param token 业务会话凭证。
 * @returns 有效会话及是否通过校验。
 */
func (s *AuthService) Find(token string) (Session, bool) {
	s.mu.RLock()
	session, ok := s.sessions[token]
	s.mu.RUnlock()
	if !ok || time.Now().After(session.ExpiresAt) {
		return Session{}, false
	}
	if session.ActorType == "admin" {
		var admin models.Admin
		if err := s.db.Select("role").First(&admin, "id = ? AND status = ?", session.ActorID, "active").Error; err != nil {
			return Session{}, false
		}
		session.Role = admin.Role
	} else {
		var user models.User
		if err := s.db.Select("id").First(&user, "id = ? AND status = ?", session.ActorID, "active").Error; err != nil {
			return Session{}, false
		}
	}
	return session, true
}

/**
 * Revoke 注销指定身份在其他设备上的业务会话。
 * @param actorType 身份类型，用于区分后台管理员和 C 端用户。
 * @param actorID 业务账号 ID。
 * @param keepToken 需要保留的当前设备凭证，可传空以注销全部会话。
 */
func (s *AuthService) Revoke(actorType string, actorID string, keepToken string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for key, session := range s.sessions {
		if key != keepToken && session.ActorType == actorType && session.ActorID == actorID {
			delete(s.sessions, key)
		}
	}
}

// newSession creates and stores a 24-hour local session token.
func (s *AuthService) newSession(actorID string, actorType string, role string) Session {
	session := Session{
		Token:     utils.NewID("tok"),
		ActorID:   actorID,
		ActorType: actorType,
		Role:      role,
		ExpiresAt: time.Now().Add(24 * time.Hour),
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.sessions[session.Token] = session
	return session
}
