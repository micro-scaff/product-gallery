/**
 * 提供商品管理、公开展示和资料导入 HTTP 接口。
 */
package controllers

import (
	"errors"
	"log"
	"net/http"

	"product-gallery/models"
	"product-gallery/services"
	"product-gallery/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type ProductController struct {
	app *AppContext
}

// NewProductController builds the product HTTP controller.
func NewProductController(app *AppContext) *ProductController {
	return &ProductController{app: app}
}

// assignOwnerRequest lets a super admin move a product to another receiver.
type assignOwnerRequest struct {
	OwnerAdminID string `json:"owner_admin_id"`
}

// AdminList shows every non-deleted product, including drafts and offline items.
func (ctl *ProductController) AdminList(c *gin.Context) {
	ctl.list(c, true)
}

/**
 * ClientList 返回游客和 C 端用户可查看的已上架商品分页。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ProductController) ClientList(c *gin.Context) {
	ctl.list(c, false)
}

/**
 * list 根据当前受众、搜索条件和排序查询商品分页。
 * @param c 当前 Gin 请求上下文。
 * @param admin 是否使用后台商品视图。
 */
func (ctl *ProductController) list(c *gin.Context, admin bool) {
	page, pageSize, offset := utils.Pagination(c)
	items, total, err := ctl.app.Products.List(admin, adminOwnership(c), c.Query("keyword"), c.Query("status"), c.Query("sort"), pageSize, offset)
	if err != nil {
		message := "暂时无法加载商品列表"
		if admin {
			message = err.Error()
		} else {
			log.Printf("公开商品列表查询失败 request_id=%s: %v", c.GetString("request_id"), err)
		}
		utils.Fail(c, http.StatusInternalServerError, "PRODUCT_LIST_FAILED", message)
		return
	}
	utils.OK(c, utils.Page{Items: items, Total: total, Page: page, PageSize: pageSize})
}

// AdminDetail returns any non-deleted product for management editing.
func (ctl *ProductController) AdminDetail(c *gin.Context) {
	ctl.detail(c, true)
}

/**
 * ClientDetail 返回已上架商品的公开详情。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ProductController) ClientDetail(c *gin.Context) {
	ctl.detail(c, false)
}

/**
 * detail 查询可见商品，对公开页面附加咨询状态并区分记录不存在与查询故障。
 * @param c 当前 Gin 请求上下文。
 * @param admin 是否使用后台商品视图。
 */
func (ctl *ProductController) detail(c *gin.Context, admin bool) {
	product, err := ctl.app.Products.Find(c.Param("id"), admin, adminOwnership(c))
	if err != nil {
		if !admin && !errors.Is(err, gorm.ErrRecordNotFound) {
			log.Printf("公开商品详情查询失败 request_id=%s: %v", c.GetString("request_id"), err)
			utils.Fail(c, http.StatusInternalServerError, "PRODUCT_DETAIL_FAILED", "暂时无法加载商品详情")
			return
		}
		utils.Fail(c, http.StatusNotFound, "PRODUCT_NOT_FOUND", "商品不存在或已下架")
		return
	}
	if admin {
		utils.OK(c, product)
		return
	}
	payload := struct {
		models.Product
		ChatAvailable bool `json:"chat_available"`
	}{Product: product, ChatAvailable: ctl.app.Settings.ChatAvailable(product)}
	utils.OK(c, payload)
}

/**
 * Create 以当前管理员的业务身份创建商品草稿。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ProductController) Create(c *gin.Context) {
	var req services.ProductInput
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "请求参数格式不正确")
		return
	}
	product, err := ctl.app.Products.Create(req, currentSession(c))
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "PRODUCT_CREATE_FAILED", err.Error())
		return
	}
	utils.Created(c, product)
}

/**
 * Update 保存当前管理员负责的商品字段。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ProductController) Update(c *gin.Context) {
	var req services.ProductPatch
	if err := c.ShouldBindJSON(&req); err != nil {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "请求参数格式不正确")
		return
	}
	product, err := ctl.app.Products.Update(c.Param("id"), adminOwnership(c), req)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "PRODUCT_UPDATE_FAILED", err.Error())
		return
	}
	utils.OK(c, product)
}

// Publish makes a product visible on the C-end product list.
func (ctl *ProductController) Publish(c *gin.Context) {
	ctl.setStatus(c, "published")
}

// Offline hides a product from C-end users without deleting management history.
func (ctl *ProductController) Offline(c *gin.Context) {
	ctl.setStatus(c, "offline")
}

/**
 * setStatus 修改当前管理员可写商品的状态。
 * @param c 当前 Gin 请求上下文。
 * @param status 目标商品状态。
 */
func (ctl *ProductController) setStatus(c *gin.Context, status string) {
	if err := ctl.app.Products.SetStatus(c.Param("id"), adminOwnership(c), status); err != nil {
		utils.Fail(c, http.StatusBadRequest, "PRODUCT_STATUS_FAILED", err.Error())
		return
	}
	utils.OK(c, gin.H{"ok": true})
}

/**
 * Delete 软删除管理员可写的商品，历史会话仍可查阅。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ProductController) Delete(c *gin.Context) {
	if err := ctl.app.Products.SoftDelete(c.Param("id"), adminOwnership(c)); err != nil {
		utils.Fail(c, http.StatusBadRequest, "PRODUCT_DELETE_FAILED", err.Error())
		return
	}
	utils.OK(c, gin.H{"ok": true})
}

// AssignOwner changes the default receiver used when new product chats are made.
func (ctl *ProductController) AssignOwner(c *gin.Context) {
	var req assignOwnerRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.OwnerAdminID == "" {
		utils.Fail(c, http.StatusBadRequest, "INVALID_BODY", "负责人不能为空")
		return
	}
	if err := ctl.app.Products.AssignOwner(c.Param("id"), req.OwnerAdminID); err != nil {
		utils.Fail(c, http.StatusBadRequest, "ASSIGN_OWNER_FAILED", err.Error())
		return
	}
	utils.OK(c, gin.H{"ok": true})
}

/**
 * ConvertDocument 解析已上传的资料并返回 Markdown，成功后才保存原文件。
 * @param c 当前 Gin 请求上下文。
 */
func (ctl *ProductController) ConvertDocument(c *gin.Context) {
	if _, err := ctl.app.Products.Find(c.Param("id"), true, adminOwnership(c)); err != nil {
		utils.Fail(c, http.StatusNotFound, "PRODUCT_NOT_FOUND", "商品不存在或无权访问")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, services.MaxDocumentBytes+(1<<20))
	defer clearMultipart(c)
	file, err := c.FormFile("file")
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "FILE_REQUIRED", "请上传文件")
		return
	}
	markdown, err := services.ConvertDocument(c.Request.Context(), file)
	if err != nil {
		utils.Fail(c, http.StatusUnprocessableEntity, "DOCUMENT_CONVERSION_FAILED", err.Error())
		return
	}
	url, err := ctl.app.Uploads.Save("document", currentSession(c).ActorID, file)
	if err != nil {
		utils.Fail(c, http.StatusBadRequest, "UPLOAD_FAILED", err.Error())
		return
	}
	utils.OK(c, gin.H{"markdown": markdown, "file_url": url})
}

/**
 * adminOwnership 返回普通管理员可访问数据的归属筛选。
 * @param c 当前 Gin 请求上下文。
 * @returns 普通管理员 ID，超级管理员和公开路由返回空串。
 */
func adminOwnership(c *gin.Context) string {
	session := currentSession(c)
	if session.ActorType == "admin" && session.Role != "super_admin" {
		return session.ActorID
	}
	return ""
}
