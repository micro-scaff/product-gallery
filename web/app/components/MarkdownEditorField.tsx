"use client";

/** 共享商品 Markdown 编辑器与预览组件。 */
import dynamic from "next/dynamic";
import { publicMarkdownOptions } from "./markdown-preview";

type MarkdownEditorProps = {
  value?: string;
  height?: string;
  onChange?: (value?: string) => void;
};

type MarkdownPreviewProps = {
  source?: string;
  height?: string;
  appearance?: "light" | "dark";
};

// 编辑器依赖浏览器 API，只在客户端加载。
const MarkdownEditor = dynamic(() => import("@uiw/react-markdown-editor").then(module => module.default), { ssr: false });

// 编辑和详情共用同一个 Markdown 渲染器及地址规则。
const MarkdownPreview = dynamic(() => import("@uiw/react-markdown-editor").then(module => module.default.Markdown), { ssr: false });

/**
 * 提供商品 Markdown 编辑和即时预览。
 * @param props 弹性编辑区域的值、最小高度及变更回调。
 * @returns 可用于后台表单的编辑器。
 */
export function MarkdownEditorField({ value = "", height = "320px", onChange }: MarkdownEditorProps) {
  return (
    <div
      className="markdown-editor-wrap"
      data-color-mode="light">
      <MarkdownEditor
        value={value}
        height={height}
        onChange={nextValue => onChange?.(nextValue)}
        previewProps={publicMarkdownOptions}
      />
    </div>
  );
}

/**
 * 以一致的规则展示已发布或编辑中的商品详情。
 * @param props Markdown 源文本、可选区域高度和颜色模式，默认使用浅色。
 * @returns 过滤原始 HTML 后的 Markdown 预览区域。
 */
export function MarkdownPreviewBox({ source = "", height, appearance = "light" }: MarkdownPreviewProps) {
  return (
    <div
      className="markdown-preview-wrap"
      data-color-mode={appearance}
      style={{ height }}>
      <MarkdownPreview
        source={source || "暂无 Markdown 内容"}
        {...publicMarkdownOptions}
      />
    </div>
  );
}
