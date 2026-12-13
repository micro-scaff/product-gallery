/**
 * 对外提供系统聊天配置查询和更新接口。
 */
package controllers

import (
	"net/http"

	"product-gallery/utils"

	"github.com/gin-gonic/gin"
)

type SettingController struct {
	app *AppContext
}

// NewSettingController builds the management settings controller.
func NewSettingController(app *AppContext) *SettingController {
	return &SettingController{app: app}
}

// chatSettingRequest updates the global chat availability switch.
type chatSettingRequest struct {
	Value string `json:"value"`
}

// Chat returns the global chat policy used when a product inherits the setting.
func (ctl *SettingController) Chat(c *gin.Context) {
	setting, err := ctl.app.Settings.ChatPolicy()
	if err != nil {
		utils.Fail(c, http.StatusInternalServerError, "SETTING_LOAD_FAILED", err.Error())
		return
	}
	utils.OK(c, setting)
}

/**
 * UpdateChat 用当前超级管理员身份保存系统聊天配置。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *SettingController) UpdateChat(c *gin.Context) {
	var req chatSettingRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Value == "" {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "配置值不能为空")
		return
	}
	setting, err := ctl.app.Settings.UpdateChatPolicy(req.Value, currentSession(c).ActorID)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "SETTING_UPDATE_FAILED", err.Error())
		return
	}
	c.Set("audit_target_id", setting.Key)
	utils.OK(c, setting)
}
