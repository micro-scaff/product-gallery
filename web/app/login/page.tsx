/** 展厅登录路由，仅接受已知的站内登录后返回地址。 */
import type { Metadata } from "next";
import ClientLoginPage from "../pages/ClientLoginPage";

export const metadata: Metadata = { title: "登录 | Product Gallery" };

/**
 * 读取可选的展厅返回地址并渲染浏览器表单。
 * @param props Next.js 页面查询参数。
 * @returns 展厅登录组件。
 */
export default async function LoginRoute({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const returnTo = typeof next === "string" && (/^\/products(?:\/[\w-]+)?$/.test(next) || next === "/") ? next : "/profile";
  return <ClientLoginPage returnTo={returnTo} />;
}
