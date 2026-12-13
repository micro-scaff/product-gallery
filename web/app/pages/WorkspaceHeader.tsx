/**
 * 管理模块统一标题、说明和操作区。
 */
import type { ReactNode } from "react";

/**
 * 渲染管理页面的主标题和当前任务入口。
 * @param props 标题、可选模块说明和操作控件。
 * @returns 当前页面的标题区域。
 */
export function WorkspaceHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="workspace-header admin-page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="admin-page-actions">{action}</div>}
    </header>
  );
}
