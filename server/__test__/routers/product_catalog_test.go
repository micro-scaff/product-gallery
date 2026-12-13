/**
 * 验证 Gin 公开商品路由的查询约束、排序分页与错误响应。
 */
package routers_test

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"testing"

	"product-gallery/controllers"
	"product-gallery/routers"
	"product-gallery/services"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
	"gorm.io/gorm/callbacks"
	"gorm.io/gorm/logger"
)

/**
 * TestPublicProductList 验证公开列表只显示已上架且未删除的商品，并在排序后分页。
 * @param t Go 测试上下文。
 */
func TestPublicProductList(t *testing.T) {
	const defaultOrder = "updated_at desc, id asc"
	cases := []struct {
		sort  string
		page  int
		order string
	}{
		{page: 2, order: defaultOrder},
		{sort: "price_asc", page: 2, order: "price IS NULL ASC, price ASC," + defaultOrder},
		{sort: "price_desc", page: 2, order: "price IS NULL ASC, price DESC," + defaultOrder},
		{sort: "unknown", page: 2, order: defaultOrder},
		{sort: "price_asc", page: 3},
	}
	for _, testCase := range cases {
		page := strconv.Itoa(testCase.page)
		t.Run(testCase.sort+"/"+page, func(t *testing.T) {
			var queries []string
			router := productTestRouter(t, func(tx *gorm.DB) {
				callbacks.BuildQuerySQL(tx)
				queries = append(queries, tx.Statement.SQL.String())
				searchConditions := []any{"published", "%陶瓷%", "%陶瓷%", "陶瓷"}
				variables := tx.Statement.Vars
				if len(variables) < len(searchConditions) || !slices.Equal(variables[:len(searchConditions)], searchConditions) {
					t.Errorf("公开可见性或关键词未正确绑定：%v", variables)
				}
				if total, ok := tx.Statement.Dest.(*int64); ok {
					*total = 4
					tx.RowsAffected = 1
				}
			})
			query := url.Values{
				"keyword":   {"  陶瓷  "},
				"page":      {page},
				"page_size": {"2"},
				"sort":      {testCase.sort},
				"status":    {"draft"},
			}
			response := httptest.NewRecorder()
			router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/client/products?"+query.Encode(), nil))

			if response.Code != http.StatusOK {
				t.Fatalf("列表应返回 200，实际 %d %s", response.Code, response.Body)
			}
			var payload struct {
				Data struct {
					Items    []json.RawMessage `json:"items"`
					Total    int               `json:"total"`
					Page     int               `json:"page"`
					PageSize int               `json:"page_size"`
				} `json:"data"`
			}
			if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
				t.Fatal(err)
			}
			if payload.Data.Items == nil || payload.Data.Total != 4 || payload.Data.Page != testCase.page || payload.Data.PageSize != 2 {
				t.Fatalf("分页响应丢失数组或分页信息：%s", response.Body)
			}
			wantQueries := 2
			if testCase.order == "" {
				wantQueries = 1
			}
			if len(queries) != wantQueries {
				t.Fatalf("预期 %d 次查询，实际 %v", wantQueries, queries)
			}
			for _, query := range queries {
				if !strings.Contains(query, "WHERE status = ? AND deleted_at IS NULL AND (title LIKE ? OR summary LIKE ? OR id = ?)") {
					t.Errorf("公开可见性与关键词条件未正确组合：%s", query)
				}
			}
			if testCase.order != "" && !strings.HasSuffix(queries[1], "ORDER BY "+testCase.order+" LIMIT ? OFFSET ?") {
				t.Errorf("排序与分页未正确组合：%s", queries[1])
			}
		})
	}
}

/**
 * TestPublicProductQueryErrors 验证公开接口保留真 404，并将查询故障隐藏在通用错误响应内。
 * @param t Go 测试上下文。
 */
func TestPublicProductQueryErrors(t *testing.T) {
	const internalMessage = "测试数据库故障细节"
	cases := []struct {
		name   string
		path   string
		err    error
		status int
		code   string
	}{
		{"记录不存在", "/api/client/products/prd_missing", gorm.ErrRecordNotFound, http.StatusNotFound, "PRODUCT_NOT_FOUND"},
		{"查询详情失败", "/api/client/products/prd_missing", errors.New(internalMessage), http.StatusInternalServerError, "PRODUCT_DETAIL_FAILED"},
		{"查询列表失败", "/api/client/products", errors.New(internalMessage), http.StatusInternalServerError, "PRODUCT_LIST_FAILED"},
	}
	for _, testCase := range cases {
		t.Run(testCase.name, func(t *testing.T) {
			router := productTestRouter(t, func(tx *gorm.DB) {
				callbacks.BuildQuerySQL(tx)
				query := tx.Statement.SQL.String()
				if strings.HasPrefix(testCase.path, "/api/client/products/") && !strings.Contains(query, "WHERE status = ? AND deleted_at IS NULL AND id = ?") {
					t.Errorf("公开详情未同时限制上架状态和删除时间：%s", query)
				}
				tx.AddError(testCase.err)
			})
			response := httptest.NewRecorder()
			router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, testCase.path, nil))
			if response.Code != testCase.status || !strings.Contains(response.Body.String(), testCase.code) {
				t.Errorf("预期 %d %s，实际 %d %s", testCase.status, testCase.code, response.Code, response.Body)
			}
			if strings.Contains(response.Body.String(), internalMessage) {
				t.Errorf("响应暴露了数据库错误：%s", response.Body)
			}
		})
	}
}

/**
 * productTestRouter 替换 GORM 数据库执行回调，使用实际的 MySQL 查询构造与 Gin 路由。
 * @param t Go 测试上下文。
 * @param query 测试提供的数据库查询回调。
 * @returns 可通过 httptest 请求的 Gin 路由。
 */
func productTestRouter(t *testing.T, query func(*gorm.DB)) *gin.Engine {
	t.Helper()
	db, err := gorm.Open(mysql.New(mysql.Config{
		DSN:                       "catalog-test@tcp(127.0.0.1:1)/catalog_test",
		SkipInitializeWithVersion: true,
	}), &gorm.Config{DisableAutomaticPing: true, Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = sqlDB.Close()
	})
	if err := db.Callback().Query().Replace("gorm:query", query); err != nil {
		t.Fatal(err)
	}
	router := gin.New()
	routers.Register(router, &controllers.AppContext{Products: services.NewProductService(db)})
	return router
}
