/**
 * 验证文本 PDF、DOCX 和无文字扫描件的文档转换。
 */
package services_test

import (
	"archive/zip"
	"bytes"
	"context"
	"fmt"
	"strings"
	"testing"

	"product-gallery/services"
)

/**
 * TestExtractDOCX 验证标题、列表、表格和 HTML 标记的处理。
 * @param t Go 测试上下文。
 */
func TestExtractDOCX(t *testing.T) {
	var file bytes.Buffer
	writer := zip.NewWriter(&file)
	document, err := writer.Create("word/document.xml")
	if err != nil {
		t.Fatal(err)
	}
	_, err = fmt.Fprint(document, `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>`+
		`<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>商品参数</w:t></w:r></w:p>`+
		`<w:p><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>可替换配件</w:t></w:r></w:p>`+
		`<w:tbl><w:tr><w:tc><w:p><w:r><w:t>名称</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>数量</w:t></w:r></w:p></w:tc></w:tr>`+
		`<w:tr><w:tc><w:p><w:r><w:t>&lt;示例&gt;</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`+
		`</w:body></w:document>`)
	if err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	markdown, err := services.ExtractDOCX(context.Background(), bytes.NewReader(file.Bytes()), int64(file.Len()))
	if err != nil {
		t.Fatal(err)
	}
	want := "## 商品参数\n\n- 可替换配件\n\n| 名称 | 数量 |\n| --- | --- |\n| &lt;示例&gt; | 2 |"
	if markdown != want {
		t.Fatalf("解析结果为 %q，期望 %q", markdown, want)
	}
}

/**
 * TestExtractPDF 验证可提取文字的 PDF 以及空页面的失败结果。
 * @param t Go 测试上下文。
 */
func TestExtractPDF(t *testing.T) {
	content := pdfFixture("BT /F1 12 Tf 20 100 Td (Product details) Tj ET")
	markdown, err := services.ExtractPDF(bytes.NewReader(content), int64(len(content)))
	if err != nil || !strings.Contains(markdown, "Product details") {
		t.Fatalf("文字 PDF 解析结果：%q，错误：%v", markdown, err)
	}
	blank := pdfFixture("")
	if _, err := services.ExtractPDF(bytes.NewReader(blank), int64(len(blank))); err == nil {
		t.Fatal("没有文字的 PDF 应返回转换失败")
	}
}

/**
 * pdfFixture 生成一页可读 PDF，无需引入二进制测试文件。
 * @param content PDF 页面指令。
 * @returns 包含交叉引用索引和标准字体的 PDF 字节数组。
 */
func pdfFixture(content string) []byte {
	objects := []string{
		`<< /Type /Catalog /Pages 2 0 R >>`,
		`<< /Type /Pages /Kids [3 0 R] /Count 1 >>`,
		`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
		fmt.Sprintf("<< /Length %d >>\nstream\n%s\nendstream", len(content), content),
		`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`,
	}
	var output bytes.Buffer
	output.WriteString("%PDF-1.4\n")
	var positions []int
	for index, object := range objects {
		positions = append(positions, output.Len())
		fmt.Fprintf(&output, "%d 0 obj\n%s\nendobj\n", index+1, object)
	}
	xref := output.Len()
	fmt.Fprintf(&output, "xref\n0 %d\n0000000000 65535 f \n", len(objects)+1)
	for _, position := range positions {
		fmt.Fprintf(&output, "%010d 00000 n \n", position)
	}
	fmt.Fprintf(&output, "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(objects)+1, xref)
	return output.Bytes()
}
