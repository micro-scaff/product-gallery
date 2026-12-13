/**
 * 验证上传内容校验和同名文件的并发隔离。
 */
package services_test

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"

	"product-gallery/services"
)

/**
 * TestSaveUpload 核对 MIME、文件名和同名目标不会覆盖现有文件。
 * @param t Go 测试上下文。
 */
func TestSaveUpload(t *testing.T) {
	var imageData bytes.Buffer
	thumbnail := image.NewRGBA(image.Rect(0, 0, 1, 1))
	thumbnail.Set(0, 0, color.Black)
	if err := png.Encode(&imageData, thumbnail); err != nil {
		t.Fatal(err)
	}
	service := services.NewUploadService(t.TempDir())
	file := uploadedFile(t, "共享 封面.png", imageData.Bytes())
	first, err := service.Save("cover", "adm_001", file)
	if err != nil || first != "/static/cover/%E5%85%B1%E4%BA%AB%20%E5%B0%81%E9%9D%A2.png-adm_001" {
		t.Fatalf("图片保存路径 %q，错误 %v", first, err)
	}
	second, err := service.Save("cover", "adm_001", file)
	if err != nil || second == first {
		t.Fatalf("同名文件应使用另一个 URL，实际 %q，错误 %v", second, err)
	}
	type uploadResult struct {
		url string
		err error
	}
	results := make(chan uploadResult, 4)
	for range cap(results) {
		go func() {
			url, err := service.Save("cover", "adm_001", file)
			results <- uploadResult{url: url, err: err}
		}()
	}
	seen := map[string]bool{first: true, second: true}
	for range cap(results) {
		result := <-results
		if result.err != nil || seen[result.url] {
			t.Errorf("并发上传接收到重复路径或错误：%q，%v", result.url, result.err)
		}
		seen[result.url] = true
	}
	if _, err := service.Save("avatar", "adm_001", uploadedFile(t, "forged.png", []byte("not an image"))); err == nil {
		t.Fatal("扩展名和实际内容不一致应阻止上传")
	}
	if _, err := service.Save("../other", "adm_001", file); err == nil {
		t.Fatal("未知业务目录应阻止上传")
	}
}

/**
 * uploadedFile 生成一个与 Gin 接收方式相同的 multipart 文件对象。
 * @param t Go 测试上下文。
 * @param name 文件名。
 * @param content 文件内容。
 * @returns 测试请求中的已解析文件头。
 */
func uploadedFile(t *testing.T, name string, content []byte) *multipart.FileHeader {
	t.Helper()
	var requestBody bytes.Buffer
	writer := multipart.NewWriter(&requestBody)
	part, err := writer.CreateFormFile("file", name)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(content); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "/uploads", &requestBody)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	file, header, err := request.FormFile("file")
	if err != nil {
		t.Fatal(err)
	}
	_ = file.Close()
	t.Cleanup(func() { _ = request.MultipartForm.RemoveAll() })
	return header
}
