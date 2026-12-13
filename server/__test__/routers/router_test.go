/**
 * 通过项目的 Gin 路由验证 Flow Talk 游客换票接口。
 */
package routers_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"product-gallery/conf"
	"product-gallery/controllers"
	"product-gallery/routers"

	"github.com/gin-gonic/gin"
)

/**
 * TestProtectedRoutesRequireSession 验证后台商品及 C 端资料拒绝未登录访问。
 * @param t Go 测试上下文。
 */
func TestProtectedRoutesRequireSession(t *testing.T) {
	router := gin.New()
	routers.Register(router, &controllers.AppContext{})
	for _, path := range []string{"/api/admin/products", "/api/admin/chats/one/messages", "/api/client/profile"} {
		t.Run(path, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, path, nil)
			response := httptest.NewRecorder()
			router.ServeHTTP(response, request)
			if response.Code != http.StatusUnauthorized {
				t.Fatalf("未登录访问应返回 401，实际 %d", response.Code)
			}
		})
	}
}

/**
 * TestClientLoginRequiresCaptcha 验证未提交验证码时不会进入密码认证。
 * @param t Go 测试上下文。
 */
func TestClientLoginRequiresCaptcha(t *testing.T) {
	router := gin.New()
	routers.Register(router, &controllers.AppContext{})
	request := httptest.NewRequest(http.MethodPost, "/api/client/auth/login", strings.NewReader(`{"phone":"13800138000","password":"demo"}`))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	if response.Code != http.StatusBadRequest || !strings.Contains(response.Body.String(), "CAPTCHA_INVALID") {
		t.Fatalf("缺失验证码时应拒绝登录，实际 %d %s", response.Code, response.Body.String())
	}
}

/**
 * TestClientFlowTalkToken 验证游客换票成功和缺少身份时的 HTTP 契约。
 * @param t 用于运行子测试并报告断言失败的测试上下文。
 */
func TestClientFlowTalkToken(t *testing.T) {
	const provider = "demo"
	const baseURL = "https://flow-talk.test"
	const tokenPath = "/api/client/flow-talk/token"
	router := gin.New()
	routers.Register(router, &controllers.AppContext{
		Config: conf.Config{
			FlowTalk: conf.FlowTalkConfig{Provider: provider, BaseURL: baseURL},
		},
	})

	t.Run("游客换票", func(t *testing.T) {
		request := httptest.NewRequest(http.MethodPost, tokenPath, strings.NewReader(`{"visitor_device_id":"visitor_42"}`))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		router.ServeHTTP(response, request)

		if response.Code != http.StatusOK {
			t.Fatalf("状态码为 %d，期望 %d，响应为 %s", response.Code, http.StatusOK, response.Body)
		}
		var payload struct {
			Data struct {
				Provider string `json:"provider"`
				Token    string `json:"token"`
				Actor    string `json:"actor"`
				Type     string `json:"type"`
				BaseURL  string `json:"base_url"`
			} `json:"data"`
		}
		if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
			t.Fatalf("解析换票响应失败：%v", err)
		}
		data := payload.Data
		if data.Provider != provider || data.BaseURL != baseURL {
			t.Errorf("换票响应未返回配置指定的 provider 和 base_url：%+v", data)
		}
		if data.Actor != "visitor_42" || data.Type != "visitor" || data.Token != "pg-visitor-visitor-42" {
			t.Errorf("换票响应未返回预期的游客身份与稳定令牌：%+v", data)
		}
	})

	t.Run("缺少身份", func(t *testing.T) {
		request := httptest.NewRequest(http.MethodPost, tokenPath, strings.NewReader(`{}`))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		router.ServeHTTP(response, request)

		if response.Code != http.StatusUnauthorized {
			t.Fatalf("状态码为 %d，期望 %d，响应为 %s", response.Code, http.StatusUnauthorized, response.Body)
		}
		var payload struct {
			Error struct {
				Code    string `json:"code"`
				Message string `json:"message"`
			} `json:"error"`
		}
		if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
			t.Fatalf("解析错误响应失败：%v", err)
		}
		if payload.Error.Code != "UNAUTHORIZED" || payload.Error.Message == "" {
			t.Errorf("错误响应未提供未登录错误码和说明：%+v", payload.Error)
		}
	})
}
