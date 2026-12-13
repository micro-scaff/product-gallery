/**
 * 将 PDF 和 DOCX 文件的可提取内容转换为 Markdown。
 */
package services

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/xml"
	"errors"
	"io"
	"mime/multipart"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	pdf "github.com/Detective-XH/gopdf"
)

const maxPDFPages = 100
const maxWordXMLBytes = 8 << 20
const maxMarkdownBytes = 2 << 20
const documentTimeout = 15 * time.Second

type wordParagraph struct {
	Style struct {
		Value string `xml:"val,attr"`
	} `xml:"pPr>pStyle"`
	Numbering *struct{} `xml:"pPr>numPr"`
	Runs      []struct {
		Text string `xml:"t"`
	} `xml:"r"`
}

type wordTable struct {
	Rows []struct {
		Cells []struct {
			Paragraphs []wordParagraph `xml:"p"`
		} `xml:"tc"`
	} `xml:"tr"`
}

/**
 * ConvertDocument 校验文件大小与内容，并转换为可编辑 Markdown。
 * @param ctx 当前 HTTP 请求上下文。
 * @param header 原始上传文件的 multipart 元数据。
 * @returns 转换后的 Markdown，或可供编辑器展示的转换错误。
 */
func ConvertDocument(ctx context.Context, header *multipart.FileHeader) (string, error) {
	if header.Size <= 0 || header.Size > MaxDocumentBytes {
		return "", errors.New("文件为空或大于 20 MB")
	}
	file, err := header.Open()
	if err != nil {
		return "", errors.New("无法读取上传的文档")
	}
	defer file.Close()
	ctx, cancel := context.WithTimeout(ctx, documentTimeout)
	defer cancel()
	switch strings.ToLower(filepath.Ext(header.Filename)) {
	case ".doc":
		return "", errors.New("请将旧版 Word 文档另存为 .docx 后上传")
	case ".docx":
		return ExtractDOCX(ctx, file, header.Size)
	case ".pdf":
		executable, err := os.Executable()
		if err != nil {
			return "", errors.New("无法启动 PDF 转换")
		}
		command := exec.CommandContext(ctx, executable, "--convert-pdf")
		command.Stdin = io.LimitReader(file, MaxDocumentBytes+1)
		command.Env = append(command.Environ(), "GOMEMLIMIT=256MiB")
		var conversionError bytes.Buffer
		command.Stderr = &conversionError
		output, err := command.Output()
		if ctx.Err() != nil {
			return "", errors.New("PDF 转换超时，请拆分文档后重试")
		}
		if err != nil {
			if _, ok := err.(*exec.ExitError); ok && conversionError.Len() < 200 && conversionError.Len() > 0 {
				return "", errors.New(strings.TrimSpace(conversionError.String()))
			}
			return "", errors.New("无法解析该 PDF，请检查文件内容")
		}
		return string(output), nil
	default:
		return "", errors.New("请选择 PDF 或 DOCX 文档")
	}
}

/**
 * ExtractPDF 提取文本型 PDF 的页面文字。
 * @param input 支持随机读取的 PDF 内容。
 * @param size PDF 文件字节数。
 * @returns Markdown 段落，或格式、页数和文字提取错误。
 */
func ExtractPDF(input io.ReaderAt, size int64) (string, error) {
	document, err := pdf.NewReader(input, size)
	if err != nil {
		return "", errors.New("无法解析 PDF，它可能损坏或需要密码")
	}
	if document.NumPage() > maxPDFPages {
		return "", errors.New("PDF 超过 100 页，请拆分后上传")
	}
	var output strings.Builder
	for index := 1; index <= document.NumPage(); index++ {
		page := document.Page(index)
		text, err := page.GetPlainText(nil)
		if err != nil {
			return "", errors.New("无法提取 PDF 文字，请检查文件内容")
		}
		text = strings.TrimSpace(text)
		if text == "" {
			continue
		}
		output.WriteString(markdownText(text))
		output.WriteString("\n\n")
		if output.Len() > maxMarkdownBytes {
			return "", errors.New("转换结果过大，请拆分文档后上传")
		}
	}
	if output.Len() == 0 {
		return "", errors.New("PDF 没有可提取的文字，扫描版暂不支持")
	}
	return strings.TrimSpace(output.String()), nil
}

/**
 * ExtractDOCX 按正文顺序提取 Word 段落、标题、列表与表格。
 * @param ctx 用于取消或限制解析时长的上下文。
 * @param input 支持随机读取的 DOCX 文件内容。
 * @param size DOCX 文件字节数。
 * @returns Markdown 正文，或 ZIP、XML、超时及空文档错误。
 */
func ExtractDOCX(ctx context.Context, input io.ReaderAt, size int64) (string, error) {
	document, err := zip.NewReader(input, size)
	if err != nil {
		return "", errors.New("文件不是有效的 DOCX 文档")
	}
	for _, file := range document.File {
		if file.Name != "word/document.xml" {
			continue
		}
		if file.UncompressedSize64 > maxWordXMLBytes {
			return "", errors.New("Word 文档正文过大，请拆分后上传")
		}
		content, err := file.Open()
		if err != nil {
			return "", errors.New("无法读取 Word 文档正文")
		}
		defer content.Close()
		return parseWordBody(ctx, xml.NewDecoder(io.LimitReader(content, maxWordXMLBytes+1)))
	}
	return "", errors.New("没有找到 Word 文档正文")
}

/**
 * parseWordBody 消费 Word 正文子元素并按原有顺序生成 Markdown 块。
 * @param ctx 转换任务的取消与超时上下文。
 * @param decoder 已限制输入长度的 XML 解码器。
 * @returns 解析结果或乱码、空文档及超时错误。
 */
func parseWordBody(ctx context.Context, decoder *xml.Decoder) (string, error) {
	var output strings.Builder
	inBody := false
	for {
		if ctx.Err() != nil {
			return "", errors.New("Word 转换超时，请拆分文档后重试")
		}
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return "", errors.New("Word 文档正文格式不正确")
		}
		if end, ok := token.(xml.EndElement); ok && end.Name.Local == "body" {
			inBody = false
		}
		start, ok := token.(xml.StartElement)
		if !ok {
			continue
		}
		if start.Name.Local == "body" {
			inBody = true
			continue
		}
		if !inBody {
			continue
		}
		var block string
		switch start.Name.Local {
		case "p":
			var paragraph wordParagraph
			err = decoder.DecodeElement(&paragraph, &start)
			block = paragraphMarkdown(paragraph)
		case "tbl":
			var table wordTable
			err = decoder.DecodeElement(&table, &start)
			block = tableMarkdown(table)
		default:
			err = decoder.Skip()
		}
		if err != nil {
			return "", errors.New("无法解析 Word 文档的段落或表格")
		}
		if block != "" {
			output.WriteString(block)
			output.WriteString("\n\n")
		}
		if output.Len() > maxMarkdownBytes {
			return "", errors.New("转换结果过大，请拆分文档后上传")
		}
	}
	if output.Len() == 0 {
		return "", errors.New("Word 文档中没有可提取的文字")
	}
	return strings.TrimSpace(output.String()), nil
}

/**
 * paragraphMarkdown 保留标题和列表标记，合并相邻 Word 文本片段。
 * @param paragraph 已解析的 Word 段落。
 * @returns 空段落返回空串，其余返回 Markdown 段落。
 */
func paragraphMarkdown(paragraph wordParagraph) string {
	var text strings.Builder
	for _, run := range paragraph.Runs {
		text.WriteString(run.Text)
	}
	content := markdownText(strings.TrimSpace(text.String()))
	if content == "" {
		return ""
	}
	style := strings.ToLower(paragraph.Style.Value)
	if style == "title" {
		return "# " + content
	}
	if level, ok := strings.CutPrefix(style, "heading"); ok && len(level) == 1 && level[0] >= '1' && level[0] <= '6' {
		return strings.Repeat("#", int(level[0]-'0')) + " " + content
	}
	if paragraph.Numbering != nil {
		return "- " + content
	}
	return content
}

/**
 * tableMarkdown 将 Word 表格的首行作为 Markdown 表头，并补齐短行。
 * @param table 已解析的 Word 表格。
 * @returns Markdown 表格，空表格返回空串。
 */
func tableMarkdown(table wordTable) string {
	columns := 0
	for _, row := range table.Rows {
		columns = max(columns, len(row.Cells))
	}
	if columns == 0 {
		return ""
	}
	var rows []string
	for index, row := range table.Rows {
		cells := make([]string, columns)
		for column, cell := range row.Cells {
			var lines []string
			for _, paragraph := range cell.Paragraphs {
				lines = append(lines, paragraphMarkdown(paragraph))
			}
			cells[column] = strings.Join(lines, " ")
		}
		rows = append(rows, "| "+strings.Join(cells, " | ")+" |")
		if index == 0 {
			rows = append(rows, "|"+strings.Repeat(" --- |", columns))
		}
	}
	return strings.Join(rows, "\n")
}

/**
 * markdownText 将源文档文字转义，避免转换结果主动生成 HTML 或链接。
 * @param value 源文档中的普通文字。
 * @returns 适合嵌入 Markdown 的纯文本。
 */
func markdownText(value string) string {
	return strings.NewReplacer("\\", "\\\\", "<", "&lt;", ">", "&gt;", "[", "\\[", "]", "\\]", "|", "\\|").Replace(value)
}
