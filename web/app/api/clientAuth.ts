/**
 * 展厅登录、游客关联和个人中心的业务接口。
 */
import { request } from "../request";
import type { ClientSession } from "../request/client-session";
import type { Captcha, User } from "./types";

export type ClientLoginInput = {
  phone: string;
  password: string;
  captcha_id: string;
  captcha_value: string;
  device_fingerprint: string;
};

export const clientAuthApi = {
  /**
   * 请求一张新的验证码。
   * @param signal 可选取消信号，用于丢弃过期响应。
   * @returns 验证码凭证和图片。
   */
  captcha(signal?: AbortSignal) {
    return request<Captcha>("/api/client/captcha", { skipAuth: true, signal });
  },

  /**
   * 登录并关联当前游客设备。
   * @param payload 手机号、密码、验证码和匿名设备 ID。
   * @returns C 端会话和用户资料。
   */
  login(payload: ClientLoginInput) {
    return request<{ session: ClientSession; user: User }>("/api/client/auth/login", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify(payload)
    });
  },

  /**
   * 刷新服务器记录的匿名设备活动时间。
   * @param deviceId 当前浏览器的匿名设备 ID。
   * @returns 保存设备记录的结果。
   */
  registerVisitor(deviceId: string) {
    return request<unknown>("/api/client/visitor-device", {
      method: "POST",
      body: JSON.stringify({ device_fingerprint: deviceId })
    });
  },

  /**
   * 读取当前登录用户的个人资料。
   * @param signal 可选取消信号。
   * @returns 用户头像、手机号及账号状态。
   */
  profile(signal?: AbortSignal) {
    return request<User>("/api/client/profile", { signal });
  },

  /**
   * 保存手机号和头像地址。
   * @param payload 个人资料表单的手机号及头像。
   * @returns 已保存的用户资料。
   */
  updateProfile(payload: { phone: string; avatar_url: string }) {
    return request<User>("/api/client/profile", { method: "PATCH", body: JSON.stringify(payload) });
  },

  /**
   * 上传当前用户的头像。
   * @param file 已通过客户端基本检查的图片。
   * @returns 服务端返回的头像地址。
   */
  async uploadAvatar(file: File) {
    const form = new FormData();
    form.set("file", file);
    form.set("file_type", "avatar");
    const result = await request<{ url: string }>("/api/client/uploads", { method: "POST", body: form });
    return result.url;
  },

  /**
   * 验证当前密码并保存新密码。
   * @param payload 当前密码及新密码。
   * @returns 修改操作结果。
   */
  changePassword(payload: { current_password: string; new_password: string }) {
    return request<{ ok: boolean }>("/api/client/profile/change-password", { method: "POST", body: JSON.stringify(payload) });
  },

  /**
   * 结束当前展厅会话。
   * @returns 服务端退出操作结果。
   */
  logout() {
    return request<{ ok: boolean }>("/api/client/auth/logout", { method: "POST" });
  }
};
