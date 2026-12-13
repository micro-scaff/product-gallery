"use client";

/** 公开展示商品封面、价格和 Markdown 介绍。 */
import { ArrowLeftOutlined, InboxOutlined, ReloadOutlined } from "@ant-design/icons";
import { Button } from "antd";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { clientProductsApi, type Product } from "../api";
import { GalleryNavigation } from "../components/GalleryNavigation";
import { MarkdownPreviewBox } from "../components/MarkdownEditorField";
import { ProductConsultation } from "../components/ProductConsultation";
import { ProductCover } from "../components/ProductCover";
import { RequestError } from "../request";
import { money } from "./format";
import styles from "./gallery.module.css";

type ProductDetailProps = {
  productId: string;
  initialProduct?: Product | null;
  initialNotFound?: boolean;
};

/**
 * 从详情路径提取商品 ID，为没有路由参数的 Next.js 404 页定位已存在的历史咨询。
 * @param pathname 当前公开页的路径。
 * @returns 已解码的商品 ID，路径不匹配时返回空字符串。
 */
function productIdFromPath(pathname: string): string {
  const match = pathname.match(/^\/products\/([^/]+)\/?$/);
  if (!match) {
    return "";
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return "";
  }
}

/**
 * 用服务端首屏数据展示商品。加载失败时保留返回目录和重试操作。
 * @param props 商品 ID、初始数据及已确定的商品不可用标记。
 * @returns 公开详情，或请求失败时的可恢复状态。
 */
export default function ProductDetailPage({ productId, initialProduct, initialNotFound = false }: ProductDetailProps) {
  const pathname = usePathname();
  const consultationProductId = productId || productIdFromPath(pathname);
  const [product, setProduct] = useState(initialProduct);
  const [notFound, setNotFound] = useState(initialNotFound);
  const [loading, setLoading] = useState(false);
  const chatAvailable = product?.chat_available ?? product?.chat_policy !== "disabled";

  /**
   * 在首屏失败后重新查询同一商品，区分下架与暂时不可用。
   * @returns 本次查询结束后的 Promise。
   */
  async function reloadProduct() {
    setLoading(true);
    try {
      setProduct(await clientProductsApi.detail(productId));
    } catch (error) {
      setNotFound(error instanceof RequestError && error.status === 404);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <GalleryNavigation />
      <main
        className={styles.gallery}
        id="main-content">
        <Link
          href="/products"
          className={styles.back}>
          <ArrowLeftOutlined aria-hidden="true" /> 返回在售商品
        </Link>

        {product ? (
          <>
            <div className={styles.detailIntro}>
              <div className={styles.detailMedia}>
                <ProductCover
                  src={product.cover_url}
                  alt={`${product.title}的商品封面`}
                  sizes="(max-width: 640px) 100vw, 58vw"
                  eager
                />
              </div>
              <section
                className={styles.detailCopy}
                aria-labelledby="product-title">
                <h1
                  id="product-title"
                  className={styles.detailTitle}>
                  {product.title}
                </h1>
                {product.summary ? <p className={styles.detailSummary}>{product.summary}</p> : null}
                {product.price != null ? <p className={styles.detailPrice}>{money(product.price)}</p> : null}
                <ProductConsultation
                  productId={consultationProductId}
                  product={product}
                  historyOnly={!chatAvailable}
                />
              </section>
            </div>
            <section
              className={styles.detailContent}
              aria-labelledby="product-details">
              <h2 id="product-details">商品详情</h2>
              {product.detail_md.trim() ? <MarkdownPreviewBox source={product.detail_md} /> : <p>暂无详细介绍。</p>}
            </section>
          </>
        ) : (
          <section
            className={styles.empty}
            aria-busy={loading}>
            <InboxOutlined
              aria-hidden="true"
              className={styles.emptyIcon}
            />
            <h1>{notFound ? "商品不存在或已下架" : "暂时无法加载商品"}</h1>
            <p>{notFound ? "你可以返回列表浏览其他在售商品。" : "请稍后重试，或返回商品列表。"}</p>
            <ProductConsultation
              productId={consultationProductId}
              historyOnly
            />
            {!notFound ? (
              <Button
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={() => void reloadProduct()}>
                重新加载
              </Button>
            ) : null}
          </section>
        )}
      </main>
    </>
  );
}
