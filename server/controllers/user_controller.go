/**
 * 提供后台用户管理和 C 端设备、资料及密码入口。
 */
package controllers

import (
	"net/http"
	"product-gallery/models"

	"product-gallery/utils"

	"github.com/gin-gonic/gin"
)

type UserController struct {
	app *AppContext
}

// NewUserController wires user-management and C-end profile routes.
func NewUserController(app *AppContext) *UserController {
	return &UserController{app: app}
}

// updateUserRequest changes only the account status.
type updateUserRequest struct {
	Status string `json:"status"`
}

// updateProfileRequest carries C-end editable profile fields.
type updateProfileRequest struct {
	Phone     string `json:"phone"`
	AvatarURL string `json:"avatar_url"`
}

// changePasswordRequest keeps the old password check in the service layer.
type changePasswordRequest struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

// visitorDeviceRequest stores an anonymous browser identity and optionally
// binds it to a logged-in user.
type visitorDeviceRequest struct {
	DeviceFingerprint string `json:"device_fingerprint"`
}

/**
 * List 返回符合筛选条件的用户，根据业务角色隐藏手机号。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *UserController) List(c *gin.Context) {
	page, pageSize, offset := utils.Pagination(c)
	items, total, err := ctl.app.Users.List(c.Query("keyword"), c.Query("status"), pageSize, offset)
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "USER_LIST_FAILED", err.Error())
		return
	}
	for index := range items {
		items[index] = visibleUser(c, items[index])
	}
	utils.OK(c, utils.Page{Items: items, Total: total, Page: page, PageSize: pageSize})
}

/**
 * Detail 返回单个用户资料并应用手机号可见权限。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *UserController) Detail(c *gin.Context) {
	user, err := ctl.app.Users.Find(c.Param("id"))
	if err != nil {
		utils.Fail(c, http.StatusNotFound, "USER_NOT_FOUND", "用户不存在")
		return
	}
	utils.OK(c, visibleUser(c, user))
}

/**
 * UpdateStatus 调整账号状态，禁用时注销其所有设备会话。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *UserController) UpdateStatus(c *gin.Context) {
	var req updateUserRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Status == "" {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "状态不能为空")
		return
	}
	if err := ctl.app.Users.UpdateStatus(c.Param("id"), req.Status); err != nil {
		utils.Fail(c, http.StatusBadRequest, "USER_UPDATE_FAILED", err.Error())
		return
	}
	if req.Status == "disabled" {
		ctl.app.Auth.Revoke("user", c.Param("id"), "")
	}
	utils.OK(c, gin.H{"ok": true})
}

/**
 * ResetPassword 修改用户的登录密码，要求该用户重新登录。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *UserController) ResetPassword(c *gin.Context) {
	var req resetPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Password == "" {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "新密码不能为空")
		return
	}
	if err := ctl.app.Users.ResetPassword(c.Param("id"), req.Password); err != nil {
		utils.Fail(c, http.StatusBadRequest, "RESET_PASSWORD_FAILED", err.Error())
		return
	}
	ctl.app.Auth.Revoke("user", c.Param("id"), "")
	utils.OK(c, gin.H{"ok": true})
}

// Profile returns the currently logged-in C-end user.
func (ctl *UserController) Profile(c *gin.Context) {
	auth := NewAuthController(ctl.app)
	session, ok := auth.sessionFromHeader(c)
	if !ok {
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

/**
 * UpdateProfile 保存用户资料，手机号变更后要求其他设备重新认证。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *UserController) UpdateProfile(c *gin.Context) {
	auth := NewAuthController(ctl.app)
	session, ok := auth.sessionFromHeader(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "UNAUTHORIZED", "未登录")
		return
	}
	var req updateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "请求参数格式不正确")
		return
	}
	user, changedPhone, err := ctl.app.Users.UpdateProfile(session.ActorID, req.Phone, req.AvatarURL)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "PROFILE_UPDATE_FAILED", err.Error())
		return
	}
	if changedPhone {
		ctl.app.Auth.Revoke("user", session.ActorID, session.Token)
	}
	utils.OK(c, user)
}

/**
 * ChangePassword 验证和修改密码，同时保留当前设备会话。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *UserController) ChangePassword(c *gin.Context) {
	auth := NewAuthController(ctl.app)
	session, ok := auth.sessionFromHeader(c)
	if !ok {
		utils.Fail(c, http.StatusUnauthorized, "UNAUTHORIZED", "未登录")
		return
	}
	var req changePasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.NewPassword == "" {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "密码参数不正确")
		return
	}
	if err := ctl.app.Users.ChangePassword(session.ActorID, req.CurrentPassword, req.NewPassword); err != nil {
		utils.Fail(c, http.StatusBadRequest, "CHANGE_PASSWORD_FAILED", "当前密码不正确")
		return
	}
	ctl.app.Auth.Revoke("user", session.ActorID, session.Token)
	utils.OK(c, gin.H{"ok": true})
}

/**
 * VisitorDevice 刷新匿名设备，只有已验证会话可以关联用户。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *UserController) VisitorDevice(c *gin.Context) {
	var req visitorDeviceRequest
	if err := c.ShouldBindJSON(&req); err != nil || !validVisitorDevice(req.DeviceFingerprint) {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "设备 ID 不能为空")
		return
	}
	var userID string
	if bearerToken(c) != "" {
		session, ok := NewAuthController(ctl.app).sessionFromHeader(c)
		if !ok || session.ActorType != "user" {
			utils.Fail(c, http.StatusUnauthorized, "UNAUTHORIZED", "登录已失效，请重新登录")
			return
		}
		userID = session.ActorID
	}
	device, err := ctl.app.Users.TouchVisitor(req.DeviceFingerprint, userID, c.GetString("request_id"))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "DEVICE_SAVE_FAILED", err.Error())
		return
	}
	utils.OK(c, device)
}

/**
 * visibleUser 掩码普通管理员查询结果中的手机号。
 * @param c 当前后台请求上下文。
 * @param user 需要展示的用户对象。
 * @returns 按当前角色权限处理后的用户对象。
 */
func visibleUser(c *gin.Context, user models.User) models.User {
	if currentSession(c).Role == "super_admin" || user.Phone == "" {
		return user
	}
	if len(user.Phone) >= 7 {
		user.Phone = user.Phone[:3] + "****" + user.Phone[len(user.Phone)-4:]
	} else {
		user.Phone = "****"
	}
	return user
}
