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

/**
 * TestProductionStartup 验证生产默认回环监听及上线配置校验。
 * @param t 测试上下文。
 */
func TestProductionStartup(t *testing.T) {
	t.Setenv("PRODUCT_GALLERY_ENV", "production")
	t.Setenv("APP_HOST", "")
	t.Setenv("APP_PORT", "18080")
	t.Setenv("PRODUCT_GALLERY_DB_USER", "gallery-release")
	t.Setenv("PRODUCT_GALLERY_DB_PASSWORD", "fixture-db-secret")
	t.Setenv("PRODUCT_GALLERY_ADMIN_PASSWORD", "fixture-admin-secret")
	valid := conf.Load()
	if valid.App.Host != "127.0.0.1" {
		t.Fatal("生产默认监听地址应在回环接口上")
	}
	if err := valid.ValidateStartup(); err != nil {
		t.Fatalf("有效生产配置被拒绝: %v", err)
	}

	for _, invalid := range []struct {
		key   string
		value string
	}{
		{key: "APP_HOST", value: "0.0.0.0"},
		{key: "APP_PORT", value: "0"},
		{key: "PRODUCT_GALLERY_DB_USER", value: "root"},
		{key: "PRODUCT_GALLERY_DB_PASSWORD", value: ""},
		{key: "PRODUCT_GALLERY_ADMIN_PASSWORD", value: conf.DefaultAdminPassword},
		{key: "PRODUCT_GALLERY_ENV", value: "prodution"},
	} {
		t.Run(invalid.key, func(t *testing.T) {
			t.Setenv(invalid.key, invalid.value)
			if err := conf.Load().ValidateStartup(); err == nil {
				t.Fatal("非法生产配置应被拒绝")
			}
		})
	}
}
