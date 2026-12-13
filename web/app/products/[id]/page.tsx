/** 公开商品详情的服务端路由与首屏查询。 */
import { notFound } from "next/navigation";
import ProductDetailPage from "../../pages/ProductDetailPage";
import type { Product } from "../../api/types";
import { serverRequestResult } from "../../request/server";

export const dynamic = "force-dynamic";

/**
 * 查询已上架商品，将不存在和暂时无法加载的情况分别交给页面处理。
 * @param props App Router 提供的异步动态路由参数。
 * @returns 当前商品详情或相应的可用性提示。
 */
export default async function ProductDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await serverRequestResult<Product>(`/api/client/products/${encodeURIComponent(id)}`);
  if (!result.ok && result.status === 404) {
    notFound();
  }
  return (
    <ProductDetailPage
      key={id}
      productId={id}
      initialProduct={result.ok ? result.data : null}
    />
  );
}
