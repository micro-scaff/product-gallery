/** 读取本次 Next.js 服务进程的展厅访问模式。 */

/**
 * 判断当前进程是否为公网只读展厅。
 * @returns 公开模式已启用时返回 true，由服务端路由据此隐藏运营和账户入口。
 */
export function isPublicGallery(): boolean {
  return process.env.PRODUCT_GALLERY_PUBLIC_ONLY === "1";
}
