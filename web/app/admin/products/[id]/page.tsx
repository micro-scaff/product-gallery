/**
 * 受保护的动态商品管理路由。
 */
import { AdminGate } from "../../../components/AdminGate";
import { AdminWorkspaceShell } from "../../../components/AdminWorkspaceShell";
import AdminProductDetailPage from "../../../pages/AdminProductDetailPage";

/**
 * 将 App Router 的商品标识传给有浏览器会话的编辑页。
 * @param props 包含当前商品标识的动态路由参数。
 * @returns 受保护的商品编辑工作区。
 */
export default async function AdminProductDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminGate>
      <AdminWorkspaceShell>
        <AdminProductDetailPage
          key={id}
          productId={id}
        />
      </AdminWorkspaceShell>
    </AdminGate>
  );
}
