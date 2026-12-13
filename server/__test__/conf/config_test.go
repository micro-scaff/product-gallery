/**
 * 验证新开发库名称和当前进程的数据库配置覆盖。
 */
package conf_test

import (
	"testing"

	"product-gallery/conf"
)

/**
 * TestDatabaseConfig 验证默认库和显式覆盖值。
 * @param t 测试上下文。
 */
func TestDatabaseConfig(t *testing.T) {
	t.Setenv("PRODUCT_GALLERY_DB_NAME", "")
	t.Setenv("PRODUCT_GALLERY_DB_PASSWORD", "")
	defaults := conf.Load().Database
	if defaults.Database != "product-gallery" || defaults.Password != "" {
		t.Fatal("默认开发库或空密码覆盖不符合约定")
	}
	t.Setenv("PRODUCT_GALLERY_DB_NAME", "fixture-db")
	t.Setenv("PRODUCT_GALLERY_DB_PASSWORD", " fixture-secret ")
	custom := conf.Load().Database
	if custom.Database != "fixture-db" || custom.Password != " fixture-secret " {
		t.Fatal("环境覆盖未生效，或数据库密码被意外修改")
	}
}
