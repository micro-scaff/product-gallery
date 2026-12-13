"use client";

/** 按展厅和运营入口提供 Ant Design 主题及页面容器。 */
import { App, ConfigProvider, Layout, theme, type ThemeConfig } from "antd";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const fontFamily = 'Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';

const workspaceTheme: ThemeConfig = {
  algorithm: theme.defaultAlgorithm,
  token: {
    borderRadius: 8,
    colorBgContainer: "#fffdf8",
    colorBorder: "#ddd6ca",
    colorInfo: "#a33d20",
    colorPrimary: "#a33d20",
    colorText: "#231f1b",
    colorTextSecondary: "#665c50",
    fontFamily
  }
};

const galleryTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    borderRadius: 8,
    colorBgBase: "#0b1220",
    colorBgContainer: "#101b2d",
    colorBgElevated: "#101b2d",
    colorBgLayout: "#0b1220",
    colorBorder: "#6081a1",
    colorBorderSecondary: "#273954",
    colorError: "#ff9aaa",
    colorInfo: "#63dcff",
    colorPrimary: "#63dcff",
    colorPrimaryHover: "#a8efff",
    colorPrimaryActive: "#4fc3e6",
    colorText: "#edf6ff",
    colorTextSecondary: "#a2b3c9",
    controlHeightLG: 44,
    fontFamily
  },
  components: {
    Button: {
      primaryColor: "#071321"
    },
    Input: {
      activeShadow: "0 0 0 2px #63dcff"
    }
  }
};

const galleryDrawer = { classNames: { root: "gallery-overlay" } };

/**
 * 按当前路由应用展厅或运营工作台主题，并为展厅抽屉保留同一组颜色。
 * @param props 当前路由的渲染内容。
 * @returns 包装业务页面的主题及布局容器。
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isWorkspace = pathname === "/admin" || pathname.startsWith("/admin/");

  return (
    <ConfigProvider
      theme={isWorkspace ? workspaceTheme : galleryTheme}
      drawer={isWorkspace ? undefined : galleryDrawer}>
      <App>
        <Layout className={isWorkspace ? "app-shell" : "app-shell gallery-interface"}>{children}</Layout>
      </App>
    </ConfigProvider>
  );
}
