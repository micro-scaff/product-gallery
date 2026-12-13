/** 首页直接展示商品目录。 */
import ProductsPage from "./pages/ProductsPage";
import type { PageResult, Product } from "./api/types";
import { serverQuery, serverRequest } from "./request/server";

export const dynamic = "force-dynamic";

/**
 * 获取首屏上架商品，并将分页信息交给展厅列表组件。
 * @returns 商品展厅首页。
 */
export default async function HomePage() {
  const page = await serverRequest<PageResult<Product>>(`/api/client/products?${serverQuery({ page: 1, page_size: 20 })}`);
  return <ProductsPage initialPage={page} />;
}
