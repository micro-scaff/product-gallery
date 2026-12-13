/**
 * 规范上传文件名和对外静态文件 URL。
 */
package utils

import (
	"net/url"
	"path/filepath"
	"strings"
	"unicode"
)

/**
 * SafeFileName 去除目录、路径分隔符和不可见字符。
 * @param name 用户上传的原始文件名。
 * @returns 可用于磁盘路径的文件名。
 */
func SafeFileName(name string) string {
	base := filepath.Base(name)
	base = strings.TrimSpace(base)
	var builder strings.Builder
	for _, r := range base {
		if r == '/' || r == '\\' || unicode.IsControl(r) {
			continue
		}
		builder.WriteRune(r)
	}
	clean := strings.TrimSpace(builder.String())
	if clean == "" || clean == "." || clean == ".." {
		return "upload"
	}
	return clean
}

/**
 * PublicStaticURL 将静态路径转成可存入数据库的 URL。
 * @param fileType 上传业务目录。
 * @param storedName 已保存的文件名。
 * @returns 正确转义的静态资源地址。
 */
func PublicStaticURL(fileType string, storedName string) string {
	return "/static/" + url.PathEscape(fileType) + "/" + url.PathEscape(storedName)
}
