"use client";

/** 全站 Ant Design 主题和基础容器，导航由各业务页面提供。 */
import { App, ConfigProvider, Layout, theme } from "antd";
import type { ReactNode } from "react";

/**
 * 为展厅和后台应用一致的颜色、排版及表单反馈主题。
 * @param props 当前路由的渲染内容。
 * @returns 包装业务页面的主题及布局容器。
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider
      theme={{
        algorithm: theme.defaultAlgorithm,
        token: {
          borderRadius: 8,
          colorBgContainer: "#fffdf8",
          colorBorder: "#ddd6ca",
          colorInfo: "#a33d20",
          colorPrimary: "#a33d20",
          colorText: "#231f1b",
          colorTextSecondary: "#665c50",
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'
        }
      }}>
      <App>
        <Layout className="app-shell">{children}</Layout>
      </App>
    </ConfigProvider>
  );
}
