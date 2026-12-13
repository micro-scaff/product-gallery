/** 在商品未上架或下架时显示公开的 404 页面。 */
import ProductDetailPage from "../../pages/ProductDetailPage";
import { isPublicGallery } from "../../request/public-gallery";

/**
 * 保持商品详情的展厅导航，为不存在的商品提供返回列表入口。
 * @returns 商品未找到状态。
 */
export default function ProductNotFound() {
  return (
    <ProductDetailPage
      productId=""
      notFound
      publicOnly={isPublicGallery()}
    />
  );
}
