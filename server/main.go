/**
 * 启动 Product Gallery HTTP 服务和受限的 PDF 转换进程。
 */
package main

import (
	"bytes"
	"fmt"
	"io"
	"log"
	"net"
	"os"

	"product-gallery/conf"
	"product-gallery/controllers"
	"product-gallery/database"
	"product-gallery/middlewares"
	"product-gallery/routers"
	"product-gallery/services"

	"github.com/gin-gonic/gin"
)

/**
 * main 根据启动参数执行转换，或装配并运行 Gin 业务服务。
 */
func main() {
	if len(os.Args) == 2 && os.Args[1] == "--convert-pdf" {
		if err := convertPDF(); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	// Load local configuration first so database, uploads and Flow Talk settings
	// are available before controllers are constructed.
	config := conf.Load()
	if err := config.ValidateStartup(); err != nil {
		log.Fatal(err)
	}
	if config.App.IsProduction() {
		gin.SetMode(gin.ReleaseMode)
	}

	db, err := database.Connect(config)
	if err != nil {
		log.Fatal("connect database failed: ", err)
	}

	// Services own business rules and database access. Controllers stay thin:
	// parse request -> call service -> return a unified response envelope.
	adminService := services.NewAdminService(db)
	app := &controllers.AppContext{
		Config:   config,
		DB:       db,
		Auth:     services.NewAuthService(db),
		Admins:   adminService,
		Users:    services.NewUserService(db),
		Products: services.NewProductService(db),
		Chats:    services.NewChatService(db, adminService),
		Settings: services.NewSettingService(db),
		Uploads:  services.NewUploadService("./static"),
	}

	// gin.Default mirrors the referenced demo and includes Logger + Recovery.
	r := gin.Default()
	// Keep local frontend integration friction low while still adding request
	// ids for debugging and future audit-log correlation.
	r.Use(middlewares.RequestID(), middlewares.CORS(), middlewares.SlowRequestMarker())

	// All HTTP routes are declared in routers.Register so the API surface is
	// easy to compare with IMPLEMENTATION.md.
	routers.Register(r, app)

	if err := r.Run(net.JoinHostPort(config.App.Host, config.App.Port)); err != nil {
		log.Fatal("start server failed: ", err)
	}
}

/**
 * convertPDF 通过标准输入接收 PDF，并将提取出的 Markdown 写到标准输出。
 * @returns 输入超限、解析失败或输出错误。
 */
func convertPDF() error {
	file, err := io.ReadAll(io.LimitReader(os.Stdin, services.MaxDocumentBytes+1))
	if err != nil || int64(len(file)) > services.MaxDocumentBytes {
		return fmt.Errorf("PDF 文件无法读取或大于 20 MB")
	}
	markdown, err := services.ExtractPDF(bytes.NewReader(file), int64(len(file)))
	if err != nil {
		return err
	}
	_, err = fmt.Fprint(os.Stdout, markdown)
	return err
}
