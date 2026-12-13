"use client";

/**
 * 为展厅页面提供一致的本地导航和登录入口。
 */
import { CodeSandboxOutlined, ExportOutlined, UserOutlined } from "@ant-design/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { clientAuthApi } from "../api/clientAuth";
import { getStoredClientSession, getVisitorDeviceId, subscribeClientSession } from "../request/client-session";
import styles from "./GalleryNavigation.module.css";

let visitorRegistration: Promise<unknown> | undefined;

/**
 * 返回可用于导航的登录状态快照。
 * @returns 浏览器是否持有有效的展厅会话。
 */
function isSignedIn(): boolean {
  return Boolean(getStoredClientSession());
}

/**
 * 返回首屏服务端的一致快照。
 * @returns 服务端无法读取浏览器会话时使用的访客状态。
 */
function isSignedInOnServer(): boolean {
  return false;
}

/**
 * 渲染展厅导航。在允许账户访问的环境登记首次访问设备。
 * @param props 当前入口是否使用公开只读模式。
 * @returns 与当前访问模式匹配的页眉。
 */
export function GalleryNavigation({ publicOnly = false }: { publicOnly?: boolean }) {
  const pathname = usePathname();
  const signedIn = useSyncExternalStore(subscribeClientSession, isSignedIn, isSignedInOnServer);
  const catalogActive = pathname === "/" || pathname.startsWith("/products");
  const accountActive = pathname === "/login" || pathname === "/profile";
  const accountHref = signedIn ? "/profile" : "/login";

  useEffect(() => {
    if (publicOnly) return;

    visitorRegistration ??= getVisitorDeviceId()
      .then(clientAuthApi.registerVisitor)
      .catch(() => {
        visitorRegistration = undefined;
      });
  }, [publicOnly]);

  return (
    <header className={styles.header}>
      <a
        className={styles.skipLink}
        href="#main-content">
        跳到主要内容
      </a>
      <div
        className={styles.bar}
        data-public-only={publicOnly || undefined}>
        <Link
          className={styles.brand}
          href="/"
          aria-label="Product Gallery 首页">
          <span
            className={styles.mark}
            aria-hidden="true">
            <CodeSandboxOutlined />
          </span>
          <span>Product Gallery</span>
        </Link>
        <nav
          aria-label="展厅导航"
          className={styles.nav}>
          <Link
            className={styles.navLink}
            href="/products"
            aria-current={catalogActive ? "page" : undefined}>
            商品展厅
          </Link>
          {!publicOnly && (
            <>
              <Link
                className={styles.navLink}
                href="/admin">
                管理后台 <ExportOutlined aria-hidden="true" />
              </Link>
              <Link
                className={styles.account}
                href={accountHref}
                aria-current={accountActive ? "page" : undefined}>
                <UserOutlined aria-hidden="true" />
                {signedIn ? "个人中心" : "登录"}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
