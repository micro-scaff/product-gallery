/**
 * 提供前后台登录、验证码和 Flow Talk 身份换票接口。
 */
package controllers

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strings"

	"product-gallery/services"
	"product-gallery/utils"

	"github.com/gin-gonic/gin"
)

type AuthController struct {
	app *AppContext
}

// NewAuthController builds an auth controller with access to shared services.
func NewAuthController(app *AppContext) *AuthController {
	return &AuthController{app: app}
}

// adminLoginRequest is the management-side login payload.
type adminLoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// userLoginRequest 包含密码登录、验证码和当前匿名设备凭证。
type userLoginRequest struct {
	Phone             string `json:"phone"`
	Password          string `json:"password"`
	CaptchaID         string `json:"captcha_id"`
	CaptchaValue      string `json:"captcha_value"`
	DeviceFingerprint string `json:"device_fingerprint"`
}

// flowTalkTokenRequest allows anonymous C-end visitors to get a stable demo
// token based on their browser/device fingerprint during local Flow Talk联调.
type flowTalkTokenRequest struct {
	VisitorDeviceID string `json:"visitor_device_id"`
}

// Captcha returns a base64 image captcha for the C-end login page.
func (ctl *AuthController) Captcha(c *gin.Context) {
	id, image, err := utils.MakeCaptcha()
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "CAPTCHA_FAILED", err.Error())
		return
	}
	utils.OK(c, gin.H{"captcha_id": id, "captcha_image": image})
}

// AdminLogin validates a plaintext password and creates an in-memory session.
func (ctl *AuthController) AdminLogin(c *gin.Context) {
	var req adminLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "请求参数格式不正确")
		return
	}
	session, admin, err := ctl.app.Auth.AdminLogin(req.Username, req.Password)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "LOGIN_FAILED", err.Error())
		return
	}
	utils.OK(c, gin.H{"session": session, "admin": admin})
}

// AdminMe returns the session stored behind the Bearer token.
func (ctl *AuthController) AdminMe(c *gin.Context) {
	session, ok := ctl.sessionFromHeader(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "UNAUTHORIZED", "未登录")
		return
	}
	utils.OK(c, session)
}

// AdminLogout deletes the in-memory token if it exists.
func (ctl *AuthController) AdminLogout(c *gin.Context) {
	token := bearerToken(c)
	if token != "" {
		ctl.app.Auth.Logout(token)
	}
	utils.OK(c, gin.H{"ok": true})
}

/**
 * ClientLogin 验证图形验证码和账号，并关联当前浏览器的游客活动。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *AuthController) ClientLogin(c *gin.Context) {
	var req userLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "请求参数格式不正确")
		return
	}
	if req.CaptchaID == "" || req.CaptchaValue == "" || !utils.VerifyCaptcha(req.CaptchaID, req.CaptchaValue) {
		utils.Fail(c, http.StatusBadRequest, "CAPTCHA_INVALID", "验证码错误")
		return
	}
	if req.DeviceFingerprint != "" && !validVisitorDevice(req.DeviceFingerprint) {
		utils.Fail(c, http.StatusBadRequest, "INVALID_VISITOR", "设备标识格式不正确，请刷新后重试")
		return
	}
	session, user, err := ctl.app.Auth.UserLogin(req.Phone, req.Password)
	if err != nil {
		utils.Fail(c, http.StatusUnauthorized, "LOGIN_FAILED", err.Error())
		return
	}
	if req.DeviceFingerprint != "" {
		if _, err := ctl.app.Users.TouchVisitor(req.DeviceFingerprint, user.ID, c.GetString("request_id")); err != nil {
			ctl.app.Auth.Logout(session.Token)
			utils.Fail(c, http.StatusInternalServerError, "DEVICE_SAVE_FAILED", "无法关联当前设备，请重试")
			return
		}
	}
	utils.OK(c, gin.H{"session": session, "user": user})
}

// ClientMe loads the C-end user represented by the current session.
func (ctl *AuthController) ClientMe(c *gin.Context) {
	session, ok := ctl.sessionFromHeader(c)
	if !ok || session.ActorType != "user" {
		utils.Fail(c, http.StatusUnauthorized, "UNAUTHORIZED", "未登录")
		return
	}
	user, err := ctl.app.Users.Find(session.ActorID)
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "USER_NOT_FOUND", "用户不存在")
		return
	}
	utils.OK(c, user)
}

// ClientLogout invalidates a C-end session token.
func (ctl *AuthController) ClientLogout(c *gin.Context) {
	token := bearerToken(c)
	if token != "" {
		ctl.app.Auth.Logout(token)
	}
	utils.OK(c, gin.H{"ok": true})
}

/**
 * FlowTalkToken 签发当前业务会话或匿名设备的临时 Flow Talk 换票身份。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *AuthController) FlowTalkToken(c *gin.Context) {
	var req flowTalkTokenRequest
	_ = c.ShouldBindJSON(&req)
	session, ok := ctl.sessionFromHeader(c)
	if !ok && bearerToken(c) == "" && validVisitorDevice(req.VisitorDeviceID) {
		utils.OK(c, gin.H{
			"provider": ctl.app.Config.FlowTalk.Provider,
			"token":    flowTalkVisitorAccessToken(req.VisitorDeviceID),
			"actor":    req.VisitorDeviceID,
			"type":     "visitor",
			"base_url": ctl.app.Config.FlowTalk.BaseURL,
		})
		return
	}

	if !ok || session.ActorType == "admin" && currentSession(c).ActorType != "admin" {
		utils.Fail(c, http.StatusUnauthorized, "UNAUTHORIZED", "未登录")
		return
	}
	utils.OK(c, gin.H{
		"provider": ctl.app.Config.FlowTalk.Provider,
		"token":    flowTalkAccessToken(session),
		"actor":    session.ActorID,
		"type":     session.ActorType,
		"base_url": ctl.app.Config.FlowTalk.BaseURL,
	})
}

/**
 * sessionFromHeader 读取已验证的会话，或从 Bearer 凭证查找账号。
 * @param c 当前 Gin 请求上下文。
 * @returns 业务会话及是否通过验证。
 */
func (ctl *AuthController) sessionFromHeader(c *gin.Context) (services.Session, bool) {
	if session := currentSession(c); session.Token != "" {
		return session, true
	}
	token := bearerToken(c)
	if token == "" || ctl.app.Auth == nil {
		return services.Session{}, false
	}
	return ctl.app.Auth.Find(token)
}

/**
 * validVisitorDevice 核对匿名标识是否适合用于业务和 Flow Talk 关联。
 * @param deviceID 客户端保留的 FingerprintJS 或随机设备标识。
 * @returns 标识非空、长度合适且只由可移植 ASCII 字符构成时返回真。
 */
func validVisitorDevice(deviceID string) bool {
	if deviceID == "" || len(deviceID) > 255 {
		return false
	}
	for _, character := range deviceID {
		if character != '-' && character != '_' && (character < '0' || character > '9') &&
			(character < 'a' || character > 'z') && (character < 'A' || character > 'Z') {
			return false
		}
	}
	return true
}

// bearerToken strips the Authorization header down to the raw token value.
func bearerToken(c *gin.Context) string {
	header := c.GetHeader("Authorization")
	if strings.HasPrefix(header, "Bearer ") {
		return strings.TrimPrefix(header, "Bearer ")
	}
	return ""
}

// flowTalkAccessToken creates a deterministic external token for Flow Talk's
// demo provider. The same Product Gallery identity must always map to the same
// Flow Talk external_id, otherwise chat history would fragment across users.
func flowTalkAccessToken(session services.Session) string {
	// Flow Talk 的 demo provider 会把 access_token 加上 "demo_" 前缀后写入
	// users.username，而 Flow Talk 当前 username 最大长度是 64。这里保留项目、
	// 身份类型和内部 ID 作为稳定映射键，同时不拼接 role，避免管理员角色名让
	// token 超长导致 /api/auth/external 返回“参数校验失败”。
	parts := []string{"pg", session.ActorType, session.ActorID}
	token := strings.Join(parts, "-")
	replacer := strings.NewReplacer(":", "-", " ", "-", "_", "-")
	return replacer.Replace(token)
}

/**
 * flowTalkVisitorAccessToken 生成长度适用于 Flow Talk 的固定访客身份。
 * @param visitorDeviceID Product Gallery 当前匿名设备标识。
 * @returns 兼容旧联调身份的稳定凭证，超长时使用碰撞概率极低的摘要。
 */
func flowTalkVisitorAccessToken(visitorDeviceID string) string {
	token := "pg-visitor-" + strings.TrimSpace(visitorDeviceID)
	if len(token) > 59 {
		digest := sha256.Sum256([]byte(visitorDeviceID))
		return "pg-visitor-" + hex.EncodeToString(digest[:20])
	}
	replacer := strings.NewReplacer(":", "-", " ", "-", "_", "-", "@", "-")
	return replacer.Replace(token)
}
