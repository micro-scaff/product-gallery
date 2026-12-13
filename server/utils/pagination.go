/**
 * 解析列表接口共用的分页参数，限制查询偏移量。
 */
package utils

import (
	"math"
	"strconv"

	"github.com/gin-gonic/gin"
)

/**
 * Pagination 解析列表页码和条数，偏移量超出整数范围时采用最大整数。
 * @param c 当前 Gin 请求上下文。
 * @returns 从 1 开始的页码，每页条数和查询偏移量。
 */
func Pagination(c *gin.Context) (int, int, int) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 20
	}
	if pageSize > 100 {
		pageSize = 100
	}
	if page-1 > math.MaxInt/pageSize {
		return page, pageSize, math.MaxInt
	}
	return page, pageSize, (page - 1) * pageSize
}
