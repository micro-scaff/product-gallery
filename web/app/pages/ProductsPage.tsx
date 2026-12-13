/** 服务端渲染公开展厅及已上架商品的查询结果。 */
import Form from "next/form";
import Image from "next/image";
import Link from "next/link";
import type { PageResult, Product } from "../api/types";
import { ArrowDownOutlined, ArrowLeftOutlined, ArrowRightOutlined, InboxOutlined, SearchOutlined, WarningOutlined } from "../components/GalleryIcons";
import { GalleryNavigation } from "../components/GalleryNavigation";
import { ProductCover } from "../components/ProductCover";
import { GalleryReloadButton } from "../components/GalleryReloadButton";
import { CatalogSubmitButton } from "../components/CatalogSubmitButton";
import { catalogHref, catalogKeywordLimit, catalogSortOptions, type CatalogQuery } from "./catalog-query";
import { money } from "./format";
import styles from "./gallery.module.css";

type ProductsPageProps = {
  query: CatalogQuery;
  result: PageResult<Product> | null;
  publicOnly: boolean;
};

/**
 * 展示目录及当前查询结果，并给空结果、过期页和服务故障提供对应操作。
 * @param props 目录查询条件、分页结果和公开模式状态。
 * @returns 可通过搜索、排序和分页链接浏览的商品展厅。
 */
export default function ProductsPage({ query, result, publicOnly }: ProductsPageProps) {
  const products = result?.items ?? [];
  const pageCount = result ? Math.max(1, Math.ceil(result.total / result.page_size)) : 1;
  const outOfRange = result !== null && result.page > pageCount;
  const hasFilters = Boolean(query.keyword || query.sort);
  const resetHref = catalogHref({ keyword: "", sort: "", page: 1 });
  const formKey = catalogHref(query);

  return (
    <>
      <GalleryNavigation publicOnly={publicOnly} />
      <main
        className={styles.gallery}
        id="main-content"
        tabIndex={-1}>
        <section
          className={styles.hero}
          aria-labelledby="gallery-title">
          <div className={styles.heroCopy}>
            <h1
              id="gallery-title"
              className={styles.heroTitle}>
              商品展厅
            </h1>
            <p>浏览在售商品，查看价格和详细介绍。</p>
            <a
              className={styles.action}
              href="#catalog">
              浏览商品 <ArrowDownOutlined aria-hidden="true" />
            </a>
          </div>
          <div className={styles.heroMedia}>
            <Image
              src="/gallery-technology.webp"
              alt=""
              fill
              unoptimized
              loading="eager"
              fetchPriority="high"
              sizes="(max-width: 1320px) 100vw, 78rem"
              className={styles.heroImage}
            />
          </div>
        </section>

        <section
          id="catalog"
          className={styles.catalog}
          aria-labelledby="catalog-title">
          <header className={styles.catalogHeader}>
            <h2 id="catalog-title">在售商品</h2>
            <p role="status">{result ? `共 ${result.total} 件商品` : ""}</p>
          </header>

          <Form
            action="/products#catalog"
            prefetch={false}
            className={styles.catalogControls}
            aria-label="查找和排序商品">
            <label
              className={styles.field}
              htmlFor="catalog-keyword">
              <span>搜索商品</span>
              <span className={styles.searchField}>
                <SearchOutlined aria-hidden="true" />
                <input
                  type="search"
                  id="catalog-keyword"
                  name="keyword"
                  key={formKey}
                  defaultValue={query.keyword}
                  maxLength={catalogKeywordLimit}
                  placeholder="名称、简介或商品编号"
                />
              </span>
            </label>
            <label
              className={styles.field}
              htmlFor="catalog-sort">
              <span>商品排序</span>
              <select
                id="catalog-sort"
                name="sort"
                key={formKey}
                defaultValue={query.sort}>
                {catalogSortOptions.map(({ value, label }) => (
                  <option
                    key={value}
                    value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.catalogActions}>
              <CatalogSubmitButton />
              {hasFilters && (
                <Link
                  className={styles.secondaryAction}
                  href={resetHref}
                  prefetch={false}>
                  清空条件
                </Link>
              )}
            </div>
          </Form>

          {!result ? (
            <div className={styles.empty}>
              <WarningOutlined
                className={styles.emptyIcon}
                aria-hidden="true"
              />
              <h3>暂时无法加载商品</h3>
              <p>重新加载时会保留当前条件。</p>
              <GalleryReloadButton href={formKey} />
            </div>
          ) : outOfRange ? (
            <div className={styles.empty}>
              <InboxOutlined
                className={styles.emptyIcon}
                aria-hidden="true"
              />
              <h3>当前页没有商品</h3>
              <p>商品数量可能已变化，可从第一页继续浏览。</p>
              <Link
                className={styles.secondaryAction}
                href={catalogHref({ ...query, page: 1 })}
                prefetch={false}>
                返回第一页
              </Link>
            </div>
          ) : products.length === 0 ? (
            <div className={styles.empty}>
              <InboxOutlined
                className={styles.emptyIcon}
                aria-hidden="true"
              />
              <h3>{query.keyword ? "没有找到匹配的商品" : "暂无在售商品"}</h3>
              <p>{query.keyword ? "可以换个关键词、输入商品编号，或清空条件。" : "商品上架后会出现在这里。"}</p>
            </div>
          ) : (
            <>
              <ul className={styles.catalogGrid}>
                {products.map(product => (
                  <li key={product.id}>
                    <Link
                      className={styles.cardLink}
                      href={catalogHref(query, product.id)}
                      prefetch={false}>
                      <div className={styles.cardMedia}>
                        <ProductCover
                          src={product.cover_url}
                          sizes="(max-width: 464px) 100vw, (max-width: 896px) 50vw, 33vw"
                        />
                      </div>
                      <div className={styles.cardCopy}>
                        <h3 className={styles.cardTitle}>{product.title}</h3>
                        {product.summary && <p className={styles.cardSummary}>{product.summary}</p>}
                        <div className={styles.cardBottom}>
                          <p className={product.price == null ? styles.unpriced : styles.cardPrice}>{product.price == null ? "暂未标价" : money(product.price)}</p>
                          <ArrowRightOutlined
                            aria-hidden="true"
                            className={styles.cardArrow}
                          />
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
              {pageCount > 1 && (
                <nav
                  className={styles.pagination}
                  aria-label="商品列表分页">
                  {result.page > 1 && (
                    <Link
                      className={styles.secondaryAction}
                      rel="prev"
                      href={catalogHref({ ...query, page: result.page - 1 })}
                      prefetch={false}>
                      <ArrowLeftOutlined aria-hidden="true" /> 上一页
                    </Link>
                  )}
                  <span aria-current="page">
                    第 {result.page} / {pageCount} 页
                  </span>
                  {result.page < pageCount && (
                    <Link
                      className={styles.secondaryAction}
                      rel="next"
                      href={catalogHref({ ...query, page: result.page + 1 })}
                      prefetch={false}>
                      下一页 <ArrowRightOutlined aria-hidden="true" />
                    </Link>
                  )}
                </nav>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}
