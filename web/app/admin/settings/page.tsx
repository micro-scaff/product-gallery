/**
 * 系统设置的受保护路由。
 */
import { AdminGate } from "../../components/AdminGate";
import { AdminWorkspaceShell } from "../../components/AdminWorkspaceShell";
import AdminSettingsPage from "../../pages/AdminSettingsPage";

/**
 * 装载当前管理模块，页面在取得浏览器会话后发起业务请求。
 * @returns 受保护的管理工作区。
 */
export default function AdminSettingsRoute() {
  return (
    <AdminGate>
      <AdminWorkspaceShell>
        <AdminSettingsPage />
      </AdminWorkspaceShell>
    </AdminGate>
  );
}
