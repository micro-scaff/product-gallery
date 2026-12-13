/** 为公开商品目录在服务端加载首屏数据。 */
import ProductsPage from "../pages/ProductsPage";
import type { PageResult, Product } from "../api/types";
import { serverQuery, serverRequest } from "../request/server";

export const dynamic = "force-dynamic";

/**
 * 请求第一页已上架商品并将实际结果交给目录。
 * @returns 商品目录页面的服务端渲染结果。
 */
export default async function ProductsRoute() {
  const page = await serverRequest<PageResult<Product>>(`/api/client/products?${serverQuery({ page: 1, page_size: 20 })}`);
  return <ProductsPage initialPage={page} />;
}
