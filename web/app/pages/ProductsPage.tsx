"use client";

/** 展示已上架商品目录，并在首屏之后加载分页结果。 */
import { ArrowDownOutlined, ArrowRightOutlined, InboxOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Button, Pagination } from "antd";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { clientProductsApi, type PageResult, type Product } from "../api";
import { GalleryNavigation } from "../components/GalleryNavigation";
import { ProductCover } from "../components/ProductCover";
import { money } from "./format";
import styles from "./gallery.module.css";

const pageSize = 20;

type ProductsPageProps = {
  initialPage?: PageResult<Product> | null;
};

/**
 * 以服务端返回的第一页为初值，区分目录为空和暂时无法加载。
 * @param props 服务端取得的已上架商品分页数据。
 * @returns 可从键盘进入商品详情、重试加载或翻页的目录。
 */
export default function ProductsPage({ initialPage }: ProductsPageProps) {
  const [result, setResult] = useState(initialPage);
  const [loadError, setLoadError] = useState(initialPage ? null : "暂时无法加载商品，请稍后重试。");
  const [loading, setLoading] = useState(false);
  const products = result?.items ?? [];

  /**
   * 请求目录的指定分页。失败时保留已显示的商品，方便稍后重试。
   * @param nextPage 从 1 开始的页码。
   * @returns 当前分页加载结束后的 Promise。
   */
  async function loadProducts(nextPage: number) {
    if (loading) {
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const page = await clientProductsApi.list({ page: nextPage, page_size: pageSize });
      setResult(page);
    } catch {
      setLoadError("暂时无法加载商品，请稍后重试。");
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
        <section
          className={styles.hero}
          aria-labelledby="gallery-title">
          <div className={styles.heroCopy}>
            <h1
              id="gallery-title"
              className={styles.heroTitle}>
              商品展厅
            </h1>
            <p>浏览已上架商品，查看价格和详细介绍。支持咨询的商品可直接联系顾问。</p>
            <a
              className={styles.action}
              href="#catalog">
              浏览商品 <ArrowDownOutlined aria-hidden="true" />
            </a>
          </div>
          <div className={styles.heroMedia}>
            <Image
              src="/gallery-still-life.webp"
              alt=""
              fill
              unoptimized
              loading="eager"
              fetchPriority="high"
              sizes="(max-width: 640px) 100vw, (max-width: 1280px) 60vw, 48rem"
              className={styles.heroImage}
            />
          </div>
        </section>

        <section
          id="catalog"
          className={styles.catalog}
          aria-labelledby="catalog-title"
          aria-busy={loading}>
          <header className={styles.catalogHeader}>
            <h2 id="catalog-title">在售商品</h2>
            {result ? <p role="status">共 {result.total} 件商品</p> : null}
          </header>

          {loadError && result ? (
            <Alert
              showIcon
              type="warning"
              title={loadError}
            />
          ) : null}

          {products.length > 0 ? (
            <ul className={styles.catalogGrid}>
              {products.map(product => (
                <li key={product.id}>
                  <Link
                    className={styles.cardLink}
                    href={`/products/${encodeURIComponent(product.id)}`}>
                    <div className={styles.cardMedia}>
                      <ProductCover
                        src={product.cover_url}
                        sizes="(max-width: 464px) 100vw, (max-width: 896px) 50vw, 33vw"
                      />
                    </div>
                    <div className={styles.cardCopy}>
                      <h3 className={styles.cardTitle}>
                        {product.title}
                        <ArrowRightOutlined
                          aria-hidden="true"
                          className={styles.cardArrow}
                        />
                      </h3>
                      {product.summary ? <p className={styles.cardSummary}>{product.summary}</p> : null}
                      {product.price != null ? <p className={styles.cardPrice}>{money(product.price)}</p> : null}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.empty}>
              <InboxOutlined
                aria-hidden="true"
                className={styles.emptyIcon}
              />
              <h3>{loading ? "正在加载商品" : loadError ? "暂时无法加载商品" : "暂无在售商品"}</h3>
              {!loading && !loadError ? <p>商品上架后会出现在这里。</p> : null}
              {!result || loadError ? (
                <Button
                  icon={<ReloadOutlined />}
                  loading={loading}
                  onClick={() => void loadProducts(1)}>
                  重新加载
                </Button>
              ) : null}
            </div>
          )}

          {result && result.total > result.page_size ? (
            <div className={styles.pagination}>
              <Pagination
                aria-label="商品列表分页"
                current={result.page}
                pageSize={result.page_size}
                total={result.total}
                showSizeChanger={false}
                disabled={loading}
                onChange={page => void loadProducts(page)}
              />
            </div>
          ) : null}
        </section>
      </main>
    </>
  );
}
