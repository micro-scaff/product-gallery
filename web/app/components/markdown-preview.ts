/** 限制商品 Markdown 预览可使用的语法扩展和资源协议。 */
import { publicAssetUrl } from "../request";

const catalogOrigin = "https://product-gallery.invalid";

/**
 * 保留 Markdown 表格等 remark 扩展，排除重新启用 HTML 和属性语法的 rehype 插件。
 * @param stage 当前解析阶段。
 * @param plugins 预览库准备加载的插件。
 * @returns 可使用的插件列表。
 */
export function filterMarkdownPlugins<Plugin>(stage: "remark" | "rehype", plugins: Plugin[]) {
  return stage === "remark" ? plugins : [];
}

/**
 * 仅保留可安全用于 Markdown 的链接和图片地址。
 * @param rawUrl Markdown 中的原始地址。
 * @param attribute 需要赋值的 HTML 属性，如 href 或 src。
 * @returns 可显示的地址。无效或不支持的协议返回 undefined。
 */
export function publicMarkdownUrl(rawUrl: string, attribute: string): string | undefined {
  if (attribute === "src") {
    return publicAssetUrl(rawUrl);
  }

  const candidate = rawUrl.trim();
  if (!candidate) {
    return undefined;
  }

  try {
    const url = new URL(candidate, catalogOrigin);
    if (["http:", "https:", "mailto:", "tel:"].includes(url.protocol)) {
      return candidate;
    }
  } catch {
    // 无效地址由 Markdown 渲染器忽略。
  }
  return undefined;
}

/** 当前 UIW 版本会反转 skipHtml 再传给 React Markdown，同时须移除 HTML 处理插件。 */
export const publicMarkdownOptions = {
  skipHtml: false,
  pluginsFilter: filterMarkdownPlugins,
  urlTransform: publicMarkdownUrl
};
