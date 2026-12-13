/** 展示已上架商品的封面、价格、Markdown 介绍和可用操作。 */
import { Suspense } from "react";
import type { Product } from "../api/types";
import { InboxOutlined, WarningOutlined } from "../components/GalleryIcons";
import { GalleryNavigation } from "../components/GalleryNavigation";
import { GalleryReloadButton } from "../components/GalleryReloadButton";
import { MarkdownPreviewBox } from "../components/MarkdownEditorField";
import { ProductConsultation } from "../components/ProductConsultation";
import { ProductCover } from "../components/ProductCover";
import { ProductBackLink, UnavailableProductBackLink, UnavailableProductHistory } from "../components/UnavailableProductLinks";
import { money } from "./format";
import styles from "./gallery.module.css";

type ProductDetailProps = {
  productId: string;
  product?: Product | null;
  notFound?: boolean;
  backHref?: string;
  retryHref?: string;
  publicOnly: boolean;
};

/**
 * 显示商品详情、未找到或暂时无法读取的页面。
 * @param props 商品、目录地址、可用性与公开模式。
 * @returns 商品详情或对应状态。
 */
export default function ProductDetailPage({ productId, product, notFound = false, backHref, retryHref, publicOnly }: ProductDetailProps) {
  const chatAvailable = product?.chat_available ?? product?.chat_policy !== "disabled";

  return (
    <>
      <GalleryNavigation publicOnly={publicOnly} />
      <main
        className={styles.gallery}
        id="main-content"
        tabIndex={-1}>
        {backHref ? (
          <ProductBackLink href={backHref} />
        ) : (
          <Suspense fallback={<ProductBackLink href="/products#catalog" />}>
            <UnavailableProductBackLink />
          </Suspense>
        )}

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
                {product.summary && <p className={styles.detailSummary}>{product.summary}</p>}
                {product.price != null ? <p className={styles.detailPrice}>{money(product.price)}</p> : <p className={styles.unpriced}>暂未标价</p>}
                <dl className={styles.productReference}>
                  <dt>商品编号</dt>
                  <dd>{product.id}</dd>
                </dl>
                {!publicOnly && (
                  <ProductConsultation
                    productId={productId}
                    product={product}
                    historyOnly={!chatAvailable}
                  />
                )}
              </section>
            </div>
            <section
              className={styles.detailContent}
              aria-labelledby="product-details">
              <h2 id="product-details">商品详情</h2>
              {product.detail_md.trim() ? (
                <MarkdownPreviewBox
                  source={product.detail_md}
                  appearance="dark"
                />
              ) : (
                <p>暂无详细介绍。</p>
              )}
            </section>
          </>
        ) : (
          <section className={styles.empty}>
            {notFound ? (
              <InboxOutlined
                className={styles.emptyIcon}
                aria-hidden="true"
              />
            ) : (
              <WarningOutlined
                className={styles.emptyIcon}
                aria-hidden="true"
              />
            )}
            <h1>{notFound ? "商品不存在或已下架" : "暂时无法加载商品"}</h1>
            <p>{notFound ? "你可以返回列表浏览其他在售商品。" : "请稍后重试，或返回商品列表。"}</p>
            {!publicOnly &&
              (productId ? (
                <ProductConsultation
                  productId={productId}
                  historyOnly
                />
              ) : (
                <UnavailableProductHistory />
              ))}
            {retryHref && <GalleryReloadButton href={retryHref} />}
          </section>
        )}
      </main>
    </>
  );
}
