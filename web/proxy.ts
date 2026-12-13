/** 在公网 Next.js 进程内隔离后台和账户路由。 */
import { NextResponse } from "next/server";
import { isPublicGallery } from "./app/request/public-gallery";

/**
 * 公网进程拒绝直接访问后台、账户和业务请求入口。
 * @returns 公网模式返回 404，私网和本地模式沿用原路由。
 */
export function proxy() {
  return isPublicGallery() ? new NextResponse(null, { status: 404 }) : NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/:path*", "/login/:path*", "/profile/:path*"]
};
