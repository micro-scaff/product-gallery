/**
 * 管理后台用户查询、状态和密码维护接口。
 */
import { buildQuery, request } from "../request";
import type { PageResult, User } from "./types";

export type AdminUserDetail = User & { created_at?: string };

type UserFilters = {
  page: number;
  page_size: number;
  keyword?: string;
  status?: User["status"];
};

export const usersApi = {
  /**
   * 按分页、关键词和状态读取用户列表。
   * @param params 当前分页和可选筛选条件。
   * @returns 分页的用户数据。
   */
  list(params: UserFilters = { page: 1, page_size: 20 }) {
    return request<PageResult<User>>(`/api/admin/users?${buildQuery(params)}`);
  },

  /**
   * 获取用户详情。
   * @param id 用户 ID。
   * @returns 权限范围内的用户资料。
   */
  detail(id: string) {
    return request<AdminUserDetail>(`/api/admin/users/${encodeURIComponent(id)}`);
  },

  /**
   * 启用或禁用用户账号。
   * @param id 用户 ID。
   * @param status 更新后的账号状态。
   * @returns 更新后的用户。
   */
  updateStatus(id: string, status: User["status"]) {
    return request<User>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    });
  },

  /**
   * 重置用户账号密码。
   * @param id 用户 ID。
   * @param password 新密码。
   * @returns 操作结果。
   */
  resetPassword(id: string, password: string) {
    return request<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ password })
    });
  }
};
