/**
 * 管理后台会话核验和路径权限入口。
 */
"use client";

import { Alert, Button, Result, Skeleton } from "antd";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { authApi, type AdminRole } from "../api";
import { RequestError } from "../request";
import { canAccessAdminPath, clearStoredAdminAuth, getStoredAdminAuth } from "../request/session";

/**
 * 核验本地登录凭证，并按服务端返回的角色限制后台页面。
 * @param props 受保护的页面内容。
 * @returns 加载状态、错误反馈或获准访问的页面。
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [role, setRole] = useState<AdminRole | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    /**
     * 向业务服务验证管理会话。
     * @returns 核验结束时兑现。
     */
    async function verifyStoredSession() {
      if (!getStoredAdminAuth()) {
        router.replace("/admin/login");
        return;
      }
      try {
        const session = await authApi.adminMe();
        if (!cancelled) {
          setRole(session.role);
        }
      } catch (failure) {
        if (cancelled) {
          return;
        }
        if (failure instanceof RequestError && failure.status === 401) {
          clearStoredAdminAuth();
          router.replace("/admin/login");
          return;
        }
        setError(failure instanceof Error ? failure.message : "无法确认管理会话");
      }
    }

    void verifyStoredSession();
    return () => {
      cancelled = true;
    };
  }, [attempt, router]);

  if (error) {
    return (
      <main className="workspace">
        <Alert
          type="error"
          title="无法访问管理服务"
          description={error}
          action={
            <Button
              onClick={() => {
                setError("");
                setAttempt(value => value + 1);
              }}>
              重试
            </Button>
          }
        />
      </main>
    );
  }

  if (!role) {
    return (
      <main
        className="workspace"
        aria-busy="true"
        aria-label="正在核验管理会话">
        <Skeleton active />
      </main>
    );
  }

  if (!canAccessAdminPath(pathname, role)) {
    return (
      <main className="workspace">
        <Result
          status="403"
          title="无权限访问"
          subTitle="当前管理员角色无法访问此模块。"
          extra={
            <Button
              type="primary"
              href="/admin/products">
              返回商品管理
            </Button>
          }
        />
      </main>
    );
  }

  return <>{children}</>;
}
