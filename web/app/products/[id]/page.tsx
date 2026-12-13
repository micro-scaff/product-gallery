/** 查询已上架商品，为真实存在的详情设置标题和摘要。 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { Product } from "../../api/types";
import ProductDetailPage from "../../pages/ProductDetailPage";
import { catalogHref, readCatalogQuery } from "../../pages/catalog-query";
import { isPublicGallery } from "../../request/public-gallery";
import { serverRequestResult } from "../../request/server";

export const dynamic = "force-dynamic";

/**
 * 在同一次渲染中为详情页面和元数据复用商品查询。
 * @param id 商品业务 ID。
 * @returns 公开详情和用于区分故障与下架的请求状态。
 */
const loadProduct = cache(async function loadProduct(id: string) {
  return serverRequestResult<Product>(`/api/client/products/${encodeURIComponent(id)}`);
});

/**
 * 为公开商品提供浏览器标题和搜索摘要。
 * @param props 当前商品路由参数。
 * @returns 可用商品的标题和摘要，或失败时的通用标题。
 */
export async function generateMetadata({ params }: PageProps<"/products/[id]">): Promise<Metadata> {
  const { id } = await params;
  const result = await loadProduct(id);
  if (result.ok) {
    return {
      title: `${result.data.title} · Product Gallery`,
      description: result.data.summary
    };
  }
  return { title: "商品详情 · Product Gallery" };
}

/**
 * 展示已上架商品详情，区分未找到和暂时不可用。
 * @param props 商品 ID 和用于返回目录的异步查询参数。
 * @returns 当前商品详情、404 或可恢复的错误状态。
 */
export default async function ProductDetailRoute({ params, searchParams }: PageProps<"/products/[id]">) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const result = await loadProduct(id);
  if (!result.ok && result.status === 404) {
    notFound();
  }
  const query = readCatalogQuery(search);
  return (
    <ProductDetailPage
      productId={id}
      product={result.ok ? result.data : null}
      backHref={catalogHref(query)}
      retryHref={result.ok ? undefined : catalogHref(query, id)}
      publicOnly={isPublicGallery()}
    />
  );
}
