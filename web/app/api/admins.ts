/**
 * 超级管理员使用的管理员账号接口。
 */
import { buildQuery, request } from "../request";
import type { Admin, PageResult } from "./types";

export const adminsApi = {
  /**
   * 读取所有启用的管理员，供负责人和接待人选择。
   * @returns 启用管理员，不包含已停用账号。
   */
  async listActive() {
    const items: Admin[] = [];
    const pageSize = 100;
    let page = 1;
    let total = 0;
    do {
      const result = await adminsApi.list({ page, page_size: pageSize });
      if (!result.items?.length) {
        break;
      }
      items.push(...result.items.filter(item => item.status === "active"));
      total = result.total;
      page += 1;
    } while ((page - 1) * pageSize < total);
    return items;
  },

  /**
   * 获取管理员列表。
   * @param params 分页页码和每页数量。
   * @returns 分页的管理员数据。
   */
  list(params = { page: 1, page_size: 20 }) {
    return request<PageResult<Admin>>(`/api/admin/admins?${buildQuery(params)}`);
  },

  /**
   * 创建普通管理员账号。
   * @param payload 新管理员账号和密码。
   * @returns 已创建的管理员。
   */
  create(payload: { username: string; password: string }) {
    return request<Admin>("/api/admin/admins", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  /**
   * 更新普通管理员账号或状态。
   * @param id 管理员 ID。
   * @param payload 需要修改的字段。
   * @returns 更新后的管理员。
   */
  update(id: string, payload: Partial<Pick<Admin, "username" | "status">>) {
    return request<Admin>(`/api/admin/admins/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  },

  /**
   * 重置普通管理员的密码。
   * @param id 管理员 ID。
   * @param password 新密码。
   * @returns 操作结果。
   */
  resetPassword(id: string, password: string) {
    return request<{ ok: boolean }>(`/api/admin/admins/${encodeURIComponent(id)}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ password })
    });
  }
};
