/**
 * 加载服务端应用、数据库、初始管理员和 Flow Talk 配置。
 */
package conf

import (
	"bufio"
	"os"
	"strings"
)

// Config keeps the local development settings in one place.
//
// The project intentionally starts with explicit local values because the
// first implementation target is a developer machine. When deployment becomes
// concrete, this struct can be filled from environment variables or a config
// file without changing controllers or services.
type Config struct {
	App        AppConfig
	Database   DatabaseConfig
	SuperAdmin SuperAdminConfig
	FlowTalk   FlowTalkConfig
}

// AppConfig controls the HTTP server.
type AppConfig struct {
	Port string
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
		adminPassword = firstNonEmpty(fileValues["super_admin.password"], "product-gallery")
	}
	config := Config{
		App: AppConfig{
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

func firstNonEmpty(value string, fallback string) string {
	if value != "" {
		return value
	}
	return fallback
}

// readAppINI is a tiny INI reader for the current local-only configuration.
// It supports the simple "[section] key = value" format used by conf/app.ini
// and deliberately ignores malformed lines so local comments do not break boot.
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

// DSN builds a MySQL DSN for GORM.
func (c DatabaseConfig) DSN() string {
	return c.Username + ":" + c.Password + "@tcp(" + c.Host + ":" + c.Port + ")/" + c.Database + "?charset=utf8mb4&parseTime=True&loc=Local"
}
