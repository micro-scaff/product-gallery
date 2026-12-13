/**
 * 校验上传文件并按业务类型保存到静态目录。
 */
package services

import (
	"errors"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"product-gallery/utils"
)

const MaxImageBytes int64 = 5 << 20
const MaxDocumentBytes int64 = 20 << 20

type UploadService struct {
	staticRoot string
}

/**
 * NewUploadService 创建静态文件上传服务。
 * @param staticRoot Web 服务提供访问的静态目录。
 * @returns 上传服务实例。
 */
func NewUploadService(staticRoot string) *UploadService {
	return &UploadService{staticRoot: staticRoot}
}

/**
 * Save 校验并以独占写入方式保存文件，同名文件保留各自内容。
 * @param fileType 业务目录，支持 avatar、cover 或 document。
 * @param userID 从业务登录态解析的上传者 ID。
 * @param file 用户上传的 multipart 文件。
 * @returns 可公开访问的静态 URL，或校验及写入错误。
 */
func (s *UploadService) Save(fileType string, userID string, file *multipart.FileHeader) (string, error) {
	if userID == "" || userID == ".." || utils.SafeFileName(userID) != userID {
		return "", errors.New("上传者身份不正确")
	}
	limit := MaxImageBytes
	switch fileType {
	case "avatar", "cover":
	case "document":
		limit = MaxDocumentBytes
	default:
		return "", errors.New("不支持该文件类型")
	}
	if file.Size <= 0 || file.Size > limit {
		return "", errors.New("文件为空或超出上传大小限制")
	}
	input, err := file.Open()
	if err != nil {
		return "", err
	}
	defer input.Close()
	var header [512]byte
	read, err := io.ReadFull(input, header[:])
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) {
		return "", err
	}
	if !allowedUpload(fileType, filepath.Ext(file.Filename), http.DetectContentType(header[:read])) {
		return "", errors.New("文件扩展名和实际格式不符，或该格式不受支持")
	}
	if _, err := input.Seek(0, io.SeekStart); err != nil {
		return "", err
	}
	name := utils.SafeFileName(file.Filename) + "-" + userID
	directory := filepath.Join(s.staticRoot, fileType)
	if err := os.MkdirAll(directory, 0755); err != nil {
		return "", err
	}
	output, err := os.OpenFile(filepath.Join(directory, name), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
	if errors.Is(err, os.ErrExist) {
		name = utils.SafeFileName(file.Filename) + "-" + utils.NewID(userID)
		output, err = os.OpenFile(filepath.Join(directory, name), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0644)
	}
	if err != nil {
		return "", err
	}
	written, copyErr := io.Copy(output, io.LimitReader(input, limit+1))
	closeErr := output.Close()
	if written > limit || copyErr != nil || closeErr != nil {
		_ = os.Remove(output.Name())
		if written > limit {
			return "", errors.New("文件超出上传大小限制")
		}
		return "", errors.Join(copyErr, closeErr)
	}
	return utils.PublicStaticURL(fileType, name), nil
}

/**
 * allowedUpload 核对业务允许的扩展名与文件内容特征。
 * @param fileType 上传的业务类型。
 * @param extension 文件扩展名，包含前导点。
 * @param contentType 文件内容探测得到的 MIME 类型。
 * @returns 扩展名与内容同时符合上传策略时返回真。
 */
func allowedUpload(fileType string, extension string, contentType string) bool {
	extension = strings.ToLower(extension)
	if fileType == "document" {
		return extension == ".pdf" && contentType == "application/pdf" ||
			extension == ".docx" && contentType == "application/zip"
	}
	switch extension {
	case ".jpg", ".jpeg":
		return contentType == "image/jpeg"
	case ".png":
		return contentType == "image/png"
	case ".gif":
		return contentType == "image/gif"
	case ".webp":
		return contentType == "image/webp"
	default:
		return false
	}
}
