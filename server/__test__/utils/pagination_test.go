/**
 * 验证列表接口共用的分页参数和查询偏移量。
 */
package utils_test

import (
	"math"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"

	"product-gallery/utils"

	"github.com/gin-gonic/gin"
)

/**
 * TestPagination 验证缺省值、有效范围、无效输入与每页条数上限。
 * @param t 用于运行子测试并报告断言失败的测试上下文。
 */
func TestPagination(t *testing.T) {
	testCases := []struct {
		name     string
		query    string
		page     int
		pageSize int
		offset   int
	}{
		{name: "默认分页", page: 1, pageSize: 20},
		{name: "每页条数下限", query: "?page=3&page_size=1", page: 3, pageSize: 1, offset: 2},
		{name: "每页条数上限", query: "?page=2&page_size=100", page: 2, pageSize: 100, offset: 100},
		{name: "超出每页条数上限", query: "?page=4&page_size=101", page: 4, pageSize: 100, offset: 300},
		{name: "无效页码", query: "?page=invalid&page_size=8", page: 1, pageSize: 8},
		{name: "页码与每页条数越过下限", query: "?page=0&page_size=0", page: 1, pageSize: 20},
		{name: "最大整数页码", query: "?page=" + strconv.Itoa(math.MaxInt), page: math.MaxInt, pageSize: 20, offset: math.MaxInt},
		{name: "超出整数上限的页码", query: "?page=" + strconv.Itoa(math.MaxInt) + "0", page: math.MaxInt, pageSize: 20, offset: math.MaxInt},
	}

	for _, testCase := range testCases {
		t.Run(testCase.name, func(t *testing.T) {
			context, _ := gin.CreateTestContext(httptest.NewRecorder())
			context.Request = httptest.NewRequest(http.MethodGet, "/"+testCase.query, nil)

			page, pageSize, offset := utils.Pagination(context)
			if page != testCase.page || pageSize != testCase.pageSize || offset != testCase.offset {
				t.Errorf("分页结果为 (%d, %d, %d)，期望 (%d, %d, %d)",
					page, pageSize, offset, testCase.page, testCase.pageSize, testCase.offset)
			}
		})
	}
}
