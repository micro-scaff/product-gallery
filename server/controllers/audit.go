/**
 * 记录关键管理操作的业务审计结果。
 */
package controllers

import (
	"log"
	"net/http"

	"product-gallery/models"
	"product-gallery/utils"

	"github.com/gin-gonic/gin"
)

/**
 * Audit 在请求完成后关联数据库中的审计记录，只保存业务身份和请求编号。
 * @param action 操作标识。
 * @param targetType 目标对象类型。
 * @returns 附加审计记录的 Gin 中间件。
 */
func (app *AppContext) Audit(action string, targetType string) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()
		if app.DB == nil {
			return
		}
		session := currentSession(c)
		result := "success"
		if c.Writer.Status() >= http.StatusBadRequest {
			result = "failed"
		}
		targetID := c.Param("id")
		if value := c.GetString("audit_target_id"); value != "" {
			targetID = value
		}
		entry := models.AuditLog{ID: utils.NewID("aud"), ActorType: session.ActorType, ActorID: session.ActorID,
			Action: action, TargetType: targetType, TargetID: targetID, Result: result, RequestID: c.GetString("request_id")}
		if err := app.DB.Create(&entry).Error; err != nil {
			log.Printf("保存审计失败 request_id=%s action=%s: %v", entry.RequestID, action, err)
		}
	}
}
