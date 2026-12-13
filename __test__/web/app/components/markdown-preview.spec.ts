/** 验证商品 Markdown 预览对语法插件与地址类型的处理。 */
import { filterMarkdownPlugins, publicMarkdownOptions, publicMarkdownUrl } from "@/app/components/markdown-preview";

it("保留 Markdown 语法扩展并排除会触发原始 HTML 解析的插件", () => {
  const plugins = ["语法扩展"];

  expect(filterMarkdownPlugins("remark", plugins)).toBe(plugins);
  expect(filterMarkdownPlugins("rehype", plugins)).toEqual([]);
  expect(publicMarkdownOptions.skipHtml).toBe(false);
});

it("保留正常网页、相对路径与锚点链接", () => {
  expect(publicMarkdownUrl("https://example.test/guide", "href")).toBe("https://example.test/guide");
  expect(publicMarkdownUrl("./guide.pdf", "href")).toBe("./guide.pdf");
  expect(publicMarkdownUrl("#规格", "href")).toBe("#规格");
});

it("将本项目上传文件解析成业务服务上的图片地址", () => {
  expect(publicMarkdownUrl("/static/cover/example.webp", "src")).toMatch(/\/static\/cover\/example\.webp$/);
  expect(publicMarkdownUrl("https://example.test/cover.webp", "src")).toBe("https://example.test/cover.webp");
});

it("不给空地址和不支持协议生成可点击或可加载的链接", () => {
  expect(publicMarkdownUrl("", "href")).toBeUndefined();
  expect(publicMarkdownUrl("file:///catalog/guide.pdf", "href")).toBeUndefined();
  expect(publicMarkdownUrl("ftp://example.test/cover.webp", "src")).toBeUndefined();
});
