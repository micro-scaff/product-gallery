"use client";

/** 为公开目录和详情提供比例固定的商品封面。 */
import { PictureOutlined } from "@ant-design/icons";
import Image from "next/image";
import { useState } from "react";
import styles from "../pages/gallery.module.css";
import { publicAssetUrl } from "../request";

type ProductCoverProps = {
  src?: string;
  alt?: string;
  sizes: string;
  eager?: boolean;
};

/**
 * 展示后端提供的图片。没有封面时，用同尺寸的中性色块保持布局稳定。
 * @param props 图片地址、替代文字、响应尺寸和首屏加载设置。
 * @returns 商品图片或占位图层。
 */
export function ProductCover({ src, alt = "", sizes, eager = false }: ProductCoverProps) {
  const [failedSource, setFailedSource] = useState<string>();
  const coverUrl = publicAssetUrl(src);
  if (coverUrl && coverUrl !== failedSource) {
    return (
      <Image
        fill
        unoptimized
        src={coverUrl}
        alt={alt}
        sizes={sizes}
        className={styles.coverImage}
        loading={eager ? "eager" : "lazy"}
        onError={() => setFailedSource(coverUrl)}
      />
    );
  }

  return (
    <span
      className={styles.coverPlaceholder}
      aria-hidden="true">
      <PictureOutlined />
    </span>
  );
}
