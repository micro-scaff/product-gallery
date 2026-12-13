/**
 * 提供 Gin 路由共享的业务会话与管理角色检查。
 */
package controllers

import (
	"net/http"

	"product-gallery/services"
	"product-gallery/utils"

	"github.com/gin-gonic/gin"
)

const sessionContextKey = "business_session"

/**
 * RequireSession 限制路由只接受指定类型的有效业务会话。
 * @param actorType 需要的业务身份类型，支持 admin 或 user。
 * @returns 将成功验证的会话写入 Gin 上下文的中间件。
 */
func (ctl *AuthController) RequireSession(actorType string) gin.HandlerFunc {
	return func(c *gin.Context) {
		session, ok := ctl.sessionFromHeader(c)
		if !ok || session.ActorType != actorType {
			utils.Fail(c, http.StatusUnauthorized, "UNAUTHORIZED", "登录已失效，请重新登录")
			c.Abort()
			return
		}
		c.Set(sessionContextKey, session)
		c.Next()
	}
}

/**
 * RequireSuperAdmin 拒绝普通管理员调用超级管理员路由。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *AuthController) RequireSuperAdmin(c *gin.Context) {
	if currentSession(c).Role != "super_admin" {
		utils.Fail(c, http.StatusForbidden, "FORBIDDEN", "需要超级管理员权限")
		c.Abort()
		return
	}
	c.Next()
}

/**
 * currentSession 获取当前路由已验证的会话。
 * @param c 当前 Gin 请求上下文。
 * @returns 已登录会话，缺少认证中间件时返回空会话。
 */
func currentSession(c *gin.Context) services.Session {
	value, _ := c.Get(sessionContextKey)
	session, _ := value.(services.Session)
	return session
}
