/** 从服务端建立公开展厅目录，并把当前 URL 用作查询来源。 */
import type { Metadata } from "next";
import type { PageResult, Product } from "../api/types";
import ProductsPage from "../pages/ProductsPage";
import { catalogPageSize, readCatalogQuery } from "../pages/catalog-query";
import { isPublicGallery } from "../request/public-gallery";
import { serverQuery, serverRequest } from "../request/server";

export const metadata: Metadata = {
  title: "商品展厅 · Product Gallery",
  description: "搜索已上架商品，浏览商品封面、价格和详细介绍。"
};

/**
 * 查询当前目录页，首页也复用此入口。
 * @param props App Router 提供的异步 URL 查询参数。
 * @returns 目录筛选控件、当前结果或重试状态。
 */
export default async function ProductsRoute({ searchParams }: PageProps<"/products">) {
  const query = readCatalogQuery(await searchParams);
  const apiQuery = serverQuery({
    keyword: query.keyword || undefined,
    sort: query.sort || undefined,
    page: query.page,
    page_size: catalogPageSize
  });
  const result = await serverRequest<PageResult<Product>>(`/api/client/products?${apiQuery}`);
  return (
    <ProductsPage
      query={query}
      result={result}
      publicOnly={isPublicGallery()}
    />
  );
}
