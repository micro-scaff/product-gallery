/**
 * 为管理后台提供按角色显示的导航和共同的布局。
 */
"use client";

import { AppstoreOutlined, ExportOutlined, CommentOutlined, LogoutOutlined, SettingOutlined, TeamOutlined, UserSwitchOutlined } from "@ant-design/icons";
import { Button } from "antd";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { authApi } from "../api";
import { canAccessAdminPath, clearStoredAdminAuth, getStoredAdminAuth } from "../request/session";
import "./admin-workspace.css";

const adminRoutes = [
  { href: "/admin/products", label: "商品管理", icon: AppstoreOutlined },
  { href: "/admin/chats", label: "咨询会话", icon: CommentOutlined },
  { href: "/admin/users", label: "访客与用户", icon: TeamOutlined },
  { href: "/admin/admins", label: "管理员", icon: UserSwitchOutlined },
  { href: "/admin/settings", label: "系统设置", icon: SettingOutlined }
];

/**
 * 渲染管理导航并提供展厅和退出入口。
 * @param props 当前管理页内容。
 * @returns 管理工作区。
 */
export function AdminWorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const auth = getStoredAdminAuth();

  /**
   * 退出当前管理会话并返回登录入口。
   * @returns 注销流程完成时兑现。
   */
  async function logout() {
    setSigningOut(true);
    try {
      await authApi.adminLogout();
    } catch {
      // 服务暂不可用时也清除本机管理凭证。
    } finally {
      clearStoredAdminAuth();
      router.replace("/admin/login");
    }
  }

  return (
    <section className="admin-workspace-shell admin-system">
      <a
        className="admin-skip-link"
        href="#admin-main">
        跳到工作区
      </a>
      <aside className="admin-sidebar">
        <Link
          href="/admin/products"
          className="admin-sidebar-brand">
          <span
            className="admin-sidebar-mark"
            aria-hidden="true">
            <AppstoreOutlined />
          </span>
          <span>
            <strong>商品展厅</strong>
            <small>Product Gallery</small>
          </span>
        </Link>
        <nav
          className="admin-side-nav"
          aria-label="管理模块">
          {adminRoutes
            .filter(route => canAccessAdminPath(route.href, auth?.session.role ?? null))
            .map(route => {
              const active = pathname === route.href || pathname.startsWith(route.href + "/");
              const Icon = route.icon;
              return (
                <Link
                  key={route.href}
                  href={route.href}
                  aria-current={active ? "page" : undefined}
                  className={active ? "admin-side-link active" : "admin-side-link"}>
                  <Icon aria-hidden="true" />
                  {route.label}
                </Link>
              );
            })}
        </nav>
        <div className="admin-sidebar-footer">
          <div className="admin-account-context">
            <strong>{auth?.admin.username ?? "管理员"}</strong>
            <small>{auth?.session.role === "super_admin" ? "超级管理员" : "普通管理员"}</small>
          </div>
          <Link
            href="/products"
            className="admin-footer-link">
            <ExportOutlined aria-hidden="true" /> 返回展厅
          </Link>
          <Button
            type="text"
            icon={<LogoutOutlined />}
            loading={signingOut}
            onClick={logout}>
            退出登录
          </Button>
        </div>
      </aside>
      <div
        className="admin-workspace-content"
        id="admin-main"
        tabIndex={-1}>
        {children}
      </div>
    </section>
  );
}
