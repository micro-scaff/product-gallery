/**
 * 处理商品查询、草稿、负责人和生命周期规则。
 */
package services

import (
	"encoding/json"
	"errors"
	"strings"
	"time"

	"product-gallery/models"
	"product-gallery/utils"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ProductService struct {
	db *gorm.DB
}

type ProductInput struct {
	Title        string        `json:"title"`
	Summary      string        `json:"summary"`
	Price        *models.Money `json:"price"`
	CoverURL     string        `json:"cover_url"`
	DetailMD     string        `json:"detail_md"`
	OwnerAdminID string        `json:"owner_admin_id"`
	ChatPolicy   string        `json:"chat_policy"`
}

type ProductPatch struct {
	Title      *string         `json:"title"`
	Summary    *string         `json:"summary"`
	Price      json.RawMessage `json:"price"`
	CoverURL   *string         `json:"cover_url"`
	DetailMD   *string         `json:"detail_md"`
	ChatPolicy *string         `json:"chat_policy"`
}

/**
 * NewProductService 创建商品服务。
 * @param db 项目的共享数据库连接。
 * @returns 商品服务实例。
 */
func NewProductService(db *gorm.DB) *ProductService {
	return &ProductService{db: db}
}

/**
 * List 查询可见商品，并按受众应用状态筛选或价格排序。
 * @param admin 是否使用后台可见性。
 * @param ownerID 普通管理员的业务 ID，超级管理员传空。
 * @param keyword 搜索标题、简介或商品 ID 的关键词。
 * @param status 后台商品状态筛选项。
 * @param sort 公开商品价格排序，可选 price_asc 或 price_desc，其他值使用默认顺序。
 * @param pageSize 每页记录数。
 * @param offset 跳过的记录数。
 * @returns 商品、分页总条数及查询错误。
 */
func (s *ProductService) List(admin bool, ownerID string, keyword string, status string, sort string, pageSize int, offset int) ([]models.Product, int64, error) {
	products := make([]models.Product, 0)
	var total int64
	query := productScope(s.db.Model(&models.Product{}), admin, ownerID)
	if admin && status != "" {
		query = query.Where("status = ?", status)
	}
	if keyword = strings.TrimSpace(keyword); keyword != "" {
		like := "%" + keyword + "%"
		query = query.Where("title LIKE ? OR summary LIKE ? OR id = ?", like, like, keyword)
	}
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if int64(offset) >= total {
		return products, total, nil
	}
	if !admin {
		switch sort {
		case "price_asc":
			query = query.Order("price IS NULL ASC, price ASC")
		case "price_desc":
			query = query.Order("price IS NULL ASC, price DESC")
		}
	}
	err := query.Order("updated_at desc, id asc").Limit(pageSize).Offset(offset).Find(&products).Error
	return products, total, err
}

/**
 * Find 按受众查询一件可见商品。
 * @param id 商品业务 ID。
 * @param admin 是否允许查看非公开商品。
 * @param ownerID 普通管理员的业务 ID，公开和超级管理员查询时传空。
 * @returns 商品记录和查询错误。
 */
func (s *ProductService) Find(id string, admin bool, ownerID string) (models.Product, error) {
	var product models.Product
	err := productScope(s.db, admin, ownerID).First(&product, "id = ?", id).Error
	return product, err
}

/**
 * FindForHistory 查询仍关联历史会话的商品，包括已下架和删除的商品。
 * @param id 商品业务 ID。
 * @returns 商品记录和查询错误。
 */
func (s *ProductService) FindForHistory(id string) (models.Product, error) {
	var product models.Product
	err := s.db.First(&product, "id = ?", id).Error
	return product, err
}

/**
 * Create 以登录账号作为创建人，新建商品草稿。
 * @param input 用户提交的商品字段。
 * @param session 已验证的管理员会话。
 * @returns 草稿记录、负责人校验错误或写入错误。
 */
func (s *ProductService) Create(input ProductInput, session Session) (models.Product, error) {
	product := models.Product{
		ID: utils.NewID("prd"), Title: strings.TrimSpace(input.Title), Summary: input.Summary,
		Price: input.Price, CoverURL: input.CoverURL, DetailMD: input.DetailMD,
		OwnerAdminID: input.OwnerAdminID, Status: "draft", ChatPolicy: input.ChatPolicy, CreatedBy: session.ActorID,
	}
	if product.ChatPolicy == "" {
		product.ChatPolicy = "inherit"
	}
	if session.Role != "super_admin" {
		product.OwnerAdminID = session.ActorID
	}
	if err := validateProduct(product); err != nil {
		return product, err
	}
	err := s.db.Transaction(func(tx *gorm.DB) error {
		if product.OwnerAdminID != "" {
			if err := lockActiveAdmin(tx, product.OwnerAdminID, "admin"); err != nil {
				return err
			}
		}
		return tx.Create(&product).Error
	})
	return product, err
}

/**
 * Update 保存商品不同字段的显式修改，允许清除可选字段。
 * @param id 商品业务 ID。
 * @param ownerID 普通管理员业务 ID，超级管理员传空。
 * @param patch 管理员明确提交的更新字段。
 * @returns 保存后的商品和错误。
 */
func (s *ProductService) Update(id string, ownerID string, patch ProductPatch) (models.Product, error) {
	return s.change(id, ownerID, func(product *models.Product) error {
		if patch.Title != nil {
			product.Title = strings.TrimSpace(*patch.Title)
		}
		if patch.Summary != nil {
			product.Summary = *patch.Summary
		}
		if patch.Price != nil && json.Unmarshal(patch.Price, &product.Price) != nil {
			return errors.New("价格需要是有效数字或留空")
		}
		if patch.CoverURL != nil {
			product.CoverURL = *patch.CoverURL
		}
		if patch.DetailMD != nil {
			product.DetailMD = *patch.DetailMD
		}
		if patch.ChatPolicy != nil {
			product.ChatPolicy = *patch.ChatPolicy
		}
		return validateProduct(*product)
	})
}

/**
 * SetStatus 切换商品上架或下架，并核对上架所需信息。
 * @param id 商品业务 ID。
 * @param ownerID 普通管理员业务 ID，超级管理员传空。
 * @param status 目标状态，支持 published 或 offline。
 * @returns 状态、必填字段或写入失败时的错误。
 */
func (s *ProductService) SetStatus(id string, ownerID string, status string) error {
	_, err := s.change(id, ownerID, func(product *models.Product) error {
		product.Status = status
		return validateProduct(*product)
	})
	return err
}

/**
 * SoftDelete 记录删除时间并从商品列表隐藏该条目，保留历史关系。
 * @param id 商品业务 ID。
 * @param ownerID 普通管理员业务 ID，超级管理员传空。
 * @returns 商品不存在、越权或写入失败时的错误。
 */
func (s *ProductService) SoftDelete(id string, ownerID string) error {
	_, err := s.change(id, ownerID, func(product *models.Product) error {
		now := time.Now()
		product.Status = "deleted"
		product.DeletedAt = &now
		return nil
	})
	return err
}

/**
 * AssignOwner 将商品交给启用的普通管理员。
 * @param id 商品业务 ID。
 * @param ownerAdminID 新负责人的管理员 ID。
 * @returns 商品或管理员不可用时的错误。
 */
func (s *ProductService) AssignOwner(id string, ownerAdminID string) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := lockActiveAdmin(tx, ownerAdminID, "admin"); err != nil {
			return err
		}
		result := productScope(tx.Model(&models.Product{}), true, "").Where("id = ?", id).Update("owner_admin_id", ownerAdminID)
		if result.Error == nil && result.RowsAffected == 0 {
			return gorm.ErrRecordNotFound
		}
		return result.Error
	})
}

/**
 * change 在锁定可写商品的事务内运行一次业务修改。
 * @param id 商品业务 ID。
 * @param ownerID 普通管理员业务 ID，超级管理员传空。
 * @param modify 对商品记录应用业务变更的函数。
 * @returns 事务中的最终商品与执行错误。
 */
func (s *ProductService) change(id string, ownerID string, modify func(*models.Product) error) (models.Product, error) {
	var product models.Product
	err := s.db.Transaction(func(tx *gorm.DB) error {
		query := productScope(tx.Clauses(clause.Locking{Strength: "UPDATE"}), true, ownerID)
		if err := query.First(&product, "id = ?", id).Error; err != nil {
			return err
		}
		if err := modify(&product); err != nil {
			return err
		}
		return tx.Save(&product).Error
	})
	return product, err
}

/**
 * productScope 根据客户端和商品归属收敛可见记录，公开查询排除任何带删除时间的商品。
 * @param query 当前查询。
 * @param admin 是否使用后台视图。
 * @param ownerID 若非空则将查询限制到该负责人的记录。
 * @returns 带商品可见性条件的查询。
 */
func productScope(query *gorm.DB, admin bool, ownerID string) *gorm.DB {
	if !admin {
		return query.Where("status = ?", "published").Where("deleted_at IS NULL")
	}
	query = query.Where("status <> ?", "deleted")
	if ownerID != "" {
		query = query.Where("owner_admin_id = ?", ownerID)
	}
	return query
}

/**
 * validateProduct 校验金额精度、聊天枚举和上架必填字段。
 * @param product 编辑或上架后的完整商品记录。
 * @returns 商品信息不满足业务约束时返回错误。
 */
func validateProduct(product models.Product) error {
	if strings.TrimSpace(product.Title) == "" {
		return errors.New("请输入商品标题")
	}
	if product.ChatPolicy != "inherit" && product.ChatPolicy != "enabled" && product.ChatPolicy != "disabled" {
		return errors.New("不支持此商品聊天设置")
	}
	if product.Price != nil && (*product.Price < 0 || *product.Price > models.MaxMoneyCents) {
		return errors.New("价格须为有效的非负金额")
	}
	if product.Status == "published" && (strings.TrimSpace(product.Summary) == "" || strings.TrimSpace(product.DetailMD) == "") {
		return errors.New("上架商品前请填写简介和详情")
	}
	return nil
}
