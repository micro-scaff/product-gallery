/** 渲染当前浏览器登录用户的个人中心。 */
import type { Metadata } from "next";
import ClientProfilePage from "../pages/ClientProfilePage";

export const metadata: Metadata = { title: "个人中心 | Product Gallery" };

/**
 * 提供个人中心的 Next.js 路由入口。
 * @returns 个人中心组件。
 */
export default function ProfileRoute() {
  return <ClientProfilePage />;
}
