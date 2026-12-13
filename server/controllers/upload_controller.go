/**
 * 接收头像、封面等经过业务授权的文件上传。
 */
package controllers

import (
	"net/http"

	"product-gallery/services"
	"product-gallery/utils"

	"github.com/gin-gonic/gin"
)

type UploadController struct {
	app *AppContext
}

// NewUploadController builds a controller around the upload service.
func NewUploadController(app *AppContext) *UploadController {
	return &UploadController{app: app}
}

/**
 * Upload 限制请求大小和上传类型，并使用已登录的业务 ID 保存文件。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *UploadController) Upload(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, services.MaxImageBytes+(1<<20))
	defer clearMultipart(c)
	file, err := c.FormFile("file")
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "FILE_REQUIRED", "请上传文件")
		return
	}
	fileType := c.PostForm("file_type")
	session := currentSession(c)
	if fileType == "" || fileType == "document" || session.ActorType == "user" && fileType != "avatar" {
		utils.Fail(c, http.StatusBadRequest, "INVALID_FILE_TYPE", "请选择当前入口支持的图片类型")
		return
	}
	url, err := ctl.app.Uploads.Save(fileType, session.ActorID, file)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "UPLOAD_FAILED", err.Error())
		return
	}
	utils.OK(c, gin.H{"url": url})
}

/**
 * clearMultipart 清除写入系统临时目录的上传副本。
 * @param c 当前 Gin 请求上下文。
 */
func clearMultipart(c *gin.Context) {
	if c.Request.MultipartForm != nil {
		_ = c.Request.MultipartForm.RemoveAll()
	}
}
