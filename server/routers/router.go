/**
 * 注册公开浏览、账号和管理后台路由及其业务权限。
 */
package routers

import (
	"product-gallery/controllers"

	"github.com/gin-gonic/gin"
)

/**
 * Register 将 Gin 路由连接到控制器及适用的会话校验。
 * @param r Gin 路由引擎。
 * @param app 应用配置和业务服务。
 */
func Register(r *gin.Engine, app *controllers.AppContext) {
	// Controllers are created once and reused by route handlers. They are light
	// wrappers around services, so keeping them here makes the route map compact.
	auth := controllers.NewAuthController(app)
	admins := controllers.NewAdminController(app)
	users := controllers.NewUserController(app)
	products := controllers.NewProductController(app)
	chats := controllers.NewChatController(app)
	settings := controllers.NewSettingController(app)
	uploads := controllers.NewUploadController(app)

	r.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"data": gin.H{"status": "ok"}})
	})
	// Uploaded files are saved under ./static and exposed from /static.
	r.Static("/static", "./static")

	api := r.Group("/api")
	{
		admin := api.Group("/admin")
		{
			admin.POST("/auth/login", auth.AdminLogin)
			admin.POST("/auth/logout", auth.AdminLogout)
			admin.Use(auth.RequireSession("admin"))
			admin.GET("/auth/me", auth.AdminMe)
			admin.GET("/admins", auth.RequireSuperAdmin, admins.List)
			admin.POST("/admins", auth.RequireSuperAdmin, app.Audit("admin_create", "admin"), admins.Create)
			admin.PATCH("/admins/:id", auth.RequireSuperAdmin, app.Audit("admin_update", "admin"), admins.Update)
			admin.POST("/admins/:id/reset-password", auth.RequireSuperAdmin, app.Audit("admin_reset_password", "admin"), admins.ResetPassword)
			admin.GET("/users", users.List)
			admin.GET("/users/:id", users.Detail)
			admin.PATCH("/users/:id", app.Audit("user_status", "user"), users.UpdateStatus)
			admin.POST("/users/:id/reset-password", app.Audit("user_reset_password", "user"), users.ResetPassword)
			admin.GET("/products", products.AdminList)
			admin.POST("/products", products.Create)
			admin.GET("/products/:id", products.AdminDetail)
			admin.PATCH("/products/:id", products.Update)
			admin.POST("/products/:id/publish", app.Audit("product_publish", "product"), products.Publish)
			admin.POST("/products/:id/offline", app.Audit("product_offline", "product"), products.Offline)
			admin.DELETE("/products/:id", app.Audit("product_delete", "product"), products.Delete)
			admin.POST("/products/:id/assign-owner", auth.RequireSuperAdmin, app.Audit("product_assign_owner", "product"), products.AssignOwner)
			admin.POST("/products/:id/convert-document", app.Audit("document_convert", "product"), products.ConvertDocument)
			admin.GET("/settings/chat", auth.RequireSuperAdmin, settings.Chat)
			admin.PATCH("/settings/chat", auth.RequireSuperAdmin, app.Audit("chat_policy", "setting"), settings.UpdateChat)
			admin.GET("/chats", chats.List)
			admin.GET("/chats/:id", chats.AdminDetail)
			admin.POST("/chats/:id/transfer", auth.RequireSuperAdmin, app.Audit("chat_transfer", "chat"), chats.Transfer)
			admin.GET("/chats/:id/messages", chats.AdminMessages)
			admin.POST("/chats/:id/messages", chats.SendAdminMessage)
			admin.POST("/chats/:id/read", chats.MarkRead)
			admin.POST("/flow-talk/token", auth.FlowTalkToken)
			admin.POST("/uploads", uploads.Upload)
		}

		// C-end routes are grouped under /api/client and are safe for product
		// browsing before login. Profile and chat token routes still read the
		// Bearer session where needed.
		client := api.Group("/client")
		{
			client.POST("/visitor-device", users.VisitorDevice)
			client.GET("/captcha", auth.Captcha)
			client.POST("/auth/login", auth.ClientLogin)
			client.POST("/auth/logout", auth.ClientLogout)
			client.GET("/auth/me", auth.RequireSession("user"), auth.ClientMe)
			client.GET("/products", products.ClientList)
			client.GET("/products/:id", products.ClientDetail)
			client.GET("/profile", auth.RequireSession("user"), users.Profile)
			client.PATCH("/profile", auth.RequireSession("user"), users.UpdateProfile)
			client.POST("/profile/change-password", auth.RequireSession("user"), users.ChangePassword)
			client.POST("/products/:id/chat", chats.CreateForProduct)
			client.POST("/products/:id/chat/messages", chats.SendForProduct)
			client.GET("/chats/:id", chats.ClientDetail)
			client.GET("/chats/:id/messages", chats.ClientMessages)
			client.POST("/flow-talk/token", auth.FlowTalkToken)
			client.POST("/uploads", auth.RequireSession("user"), uploads.Upload)
		}
	}
}
