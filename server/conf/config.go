/**
 * 加载服务端应用、数据库、初始管理员和 Flow Talk 配置。
 */
package conf

import (
	"bufio"
	"errors"
	"os"
	"strconv"
	"strings"
	"unicode/utf8"
)

// DefaultAdminPassword 是本地开发库的初始密码。
const DefaultAdminPassword = "product-gallery"

// Config 汇集服务、本地数据库、管理员和 Flow Talk 的配置。
type Config struct {
	App        AppConfig
	Database   DatabaseConfig
	SuperAdmin SuperAdminConfig
	FlowTalk   FlowTalkConfig
}

// AppConfig 记录当前环境和 HTTP 监听地址。
type AppConfig struct {
	Environment string
	Host        string
	Port        string
}

// DatabaseConfig describes the local MySQL connection.
type DatabaseConfig struct {
	Host     string
	Port     string
	Username string
	Password string
	Database string
}

type SuperAdminConfig struct {
	Username string
	Password string
}

// FlowTalkConfig stores the minimal external identity settings used by the
// token placeholder endpoint. Real Flow Talk verification can later reuse the
// same provider value.
type FlowTalkConfig struct {
	Provider            string
	BaseURL             string
	DemoPeerAccessToken string
}

/**
 * Load 加载项目配置及当前进程的数据库和初始管理员覆盖项。
 * @returns 可用于本次服务启动的配置。
 */
func Load() Config {
	fileValues := readAppINI("conf/app.ini")
	dbPassword, hasDBPassword := os.LookupEnv("PRODUCT_GALLERY_DB_PASSWORD")
	if !hasDBPassword {
		dbPassword = fileValues["database.password"]
	}
	adminPassword, hasAdminPassword := os.LookupEnv("PRODUCT_GALLERY_ADMIN_PASSWORD")
	if !hasAdminPassword {
		adminPassword = firstNonEmpty(fileValues["super_admin.password"], DefaultAdminPassword)
	}
	environment := firstNonEmpty(os.Getenv("PRODUCT_GALLERY_ENV"), "development")
	host := firstNonEmpty(os.Getenv("APP_HOST"), fileValues["app.host"])
	if environment == "production" {
		host = firstNonEmpty(host, "127.0.0.1")
	}
	config := Config{
		App: AppConfig{
			Environment: environment,
			Host:        host,
			// 8080 is reserved by the local flow-talk-server. Product Gallery
			// uses 18080 by default so both services can run together during
			// local integration testing. APP_PORT remains available when a
			// developer wants to override the business API port.
			Port: firstNonEmpty(os.Getenv("APP_PORT"), firstNonEmpty(fileValues["app.port"], "18080")),
		},
		Database: DatabaseConfig{
			Host:     firstNonEmpty(os.Getenv("PRODUCT_GALLERY_DB_HOST"), firstNonEmpty(fileValues["database.host"], "127.0.0.1")),
			Port:     firstNonEmpty(os.Getenv("PRODUCT_GALLERY_DB_PORT"), firstNonEmpty(fileValues["database.port"], "3306")),
			Username: firstNonEmpty(os.Getenv("PRODUCT_GALLERY_DB_USER"), firstNonEmpty(fileValues["database.username"], "root")),
			Password: dbPassword,
			Database: firstNonEmpty(os.Getenv("PRODUCT_GALLERY_DB_NAME"), firstNonEmpty(fileValues["database.database"], "product-gallery")),
		},
		SuperAdmin: SuperAdminConfig{
			Username: firstNonEmpty(fileValues["super_admin.username"], "admin"),
			Password: adminPassword,
		},
		FlowTalk: FlowTalkConfig{
			Provider:            firstNonEmpty(fileValues["flow_talk.provider"], "demo"),
			BaseURL:             firstNonEmpty(fileValues["flow_talk.base_url"], "http://127.0.0.1:8080"),
			DemoPeerAccessToken: firstNonEmpty(fileValues["flow_talk.demo_peer_access_token"], "product-gallery-demo-client"),
		},
	}
	return config
}

/**
 * IsProduction 判断业务进程是否启用了生产配置。
 * @returns 生产模式返回 true。
 */
func (c AppConfig) IsProduction() bool {
	return c.Environment == "production"
}

/**
 * ValidateStartup 核对生产进程的监听地址和初始账号配置。
 * @returns 生产配置缺少必要值或仍使用开发默认值时返回错误。
 */
func (c Config) ValidateStartup() error {
	if c.App.Environment == "development" {
		return nil
	}
	if !c.App.IsProduction() {
		return errors.New("PRODUCT_GALLERY_ENV 必须为 development 或 production")
	}
	if c.App.Host != "127.0.0.1" && c.App.Host != "::1" {
		return errors.New("生产业务 API 必须通过 APP_HOST 监听回环地址")
	}
	port, err := strconv.ParseUint(c.App.Port, 10, 16)
	if err != nil || port == 0 {
		return errors.New("APP_PORT 必须为 1 至 65535 的整数")
	}
	username := strings.TrimSpace(c.Database.Username)
	if username == "" || strings.EqualFold(username, "root") || strings.TrimSpace(c.Database.Password) == "" {
		return errors.New("生产环境必须通过 PRODUCT_GALLERY_DB_USER 和 PRODUCT_GALLERY_DB_PASSWORD 配置专用 MySQL 账号")
	}
	password := strings.TrimSpace(c.SuperAdmin.Password)
	if password == DefaultAdminPassword || utf8.RuneCountInString(password) < 16 {
		return errors.New("生产环境必须通过 PRODUCT_GALLERY_ADMIN_PASSWORD 设置至少 16 个字符的初始管理员密码")
	}
	return nil
}

/**
 * firstNonEmpty 在主值为空时取备用值。
 * @param value 优先选用的配置项。
 * @param fallback 本项缺失时的备用值。
 * @returns 配置项的实际值。
 */
func firstNonEmpty(value string, fallback string) string {
	if value != "" {
		return value
	}
	return fallback
}

/**
 * readAppINI 读取简单的 INI 分组和键值，跳过注释和无效行。
 * @param path 应用 INI 文件路径。
 * @returns 以分组名和键名组合索引的配置值，文件缺失时返回空映射。
 */
func readAppINI(path string) map[string]string {
	values := make(map[string]string)
	file, err := os.Open(path)
	if err != nil {
		return values
	}
	defer file.Close()

	section := ""
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, ";") || strings.HasPrefix(line, "#") {
			continue
		}
		if strings.HasPrefix(line, "[") && strings.Contains(line, "]") {
			// Section names are folded into the final map key, for example
			// [flow_talk] provider becomes flow_talk.provider.
			section = strings.TrimSpace(strings.TrimSuffix(strings.TrimPrefix(line, "["), "]"))
			continue
		}
		key, value, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		value = strings.TrimSpace(value)
		if section != "" && key != "" {
			values[section+"."+key] = value
		}
	}
	return values
}

/**
 * DSN 构造供 GORM 使用的 MySQL 连接字符串。
 * @returns 包含连接参数和字符集配置的 DSN。
 */
func (c DatabaseConfig) DSN() string {
	return c.Username + ":" + c.Password + "@tcp(" + c.Host + ":" + c.Port + ")/" + c.Database + "?charset=utf8mb4&parseTime=True&loc=Local"
}
