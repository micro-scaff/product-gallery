/**
 * 展厅及管理后台的商品请求封装。
 */
import { buildQuery, request } from "../request";
import type { ChatBinding, FlowTalkMessagePage, PageResult, Product, ProductChatMessageResult, ProductPayload } from "./types";

type MutationResult = {
  ok: boolean;
};

type AdminProductFilters = {
  page: number;
  page_size: number;
  keyword?: string;
  status?: Product["status"];
};

// clientProductsApi powers the default C-end product routes.
export const clientProductsApi = {
  // Only published products are returned by the backend on this route.
  list(params = { page: 1, page_size: 20 }) {
    return request<PageResult<Product>>(`/api/client/products?${buildQuery(params)}`);
  },

  /**
   * 获取已上架商品的详情。
   * @param id 商品 ID。
   * @returns 当前商品的详情数据。
   */
  detail(id: string) {
    return request<Product>(`/api/client/products/${encodeURIComponent(id)}`);
  },

  // Create or reuse the Product Gallery business chat binding before Flow Talk
  // handles actual messages.
  createChat(productId: string, visitorDeviceId: string) {
    return request<ChatBinding>(`/api/client/products/${encodeURIComponent(productId)}/chat`, {
      method: "POST",
      body: JSON.stringify({ visitor_device_id: visitorDeviceId })
    });
  },

  /**
   * 查询浏览器当前身份仍可访问的历史会话。
   * @param chatId 本地入口记录的业务会话 ID。
   * @param visitorDeviceId 浏览器的游客标识，登录凭证由请求层注入。
   * @returns 已通过身份校验的会话信息。
   */
  chatDetail(chatId: string, visitorDeviceId: string) {
    const query = buildQuery({ visitor_device_id: visitorDeviceId });
    return request<ChatBinding>(`/api/client/chats/${encodeURIComponent(chatId)}?${query}`);
  },

  /**
   * 通过业务服务读取当前会话历史，兼容从游客身份合并的会话。
   * @param chatId 商品咨询会话 ID。
   * @param visitorDeviceId 当前浏览器的游客标识，登录凭证由请求层注入。
   * @param beforeId 分页游标，省略时读取最近一页。
   * @returns 消息、历史页游标以及当前参与方的 Flow Talk 数字 ID。
   */
  listChatMessages(chatId: string, visitorDeviceId: string, beforeId?: number) {
    const query = buildQuery({ visitor_device_id: visitorDeviceId, before_id: beforeId });
    return request<FlowTalkMessagePage & { actor_id: number; can_send?: boolean }>(`/api/client/chats/${encodeURIComponent(chatId)}/messages?${query}`);
  },

  /**
   * 通过业务端发送文本，重试时复用同一客户端标识。
   * @param productId 商品 ID。
   * @param visitorDeviceId 当前浏览器的游客标识。
   * @param text 消息正文。
   * @param clientMessageId 这次发送及其重试使用的请求标识。
   * @returns 确认送达后的消息及会话信息。
   */
  sendChatMessage(productId: string, visitorDeviceId: string, text: string, clientMessageId: string) {
    return request<ProductChatMessageResult>(`/api/client/products/${encodeURIComponent(productId)}/chat/messages`, {
      method: "POST",
      body: JSON.stringify({
        visitor_device_id: visitorDeviceId,
        text,
        client_msg_id: clientMessageId
      })
    });
  }
};

// adminProductsApi powers the management product workspace.
export const adminProductsApi = {
  /**
   * 读取当前管理员可见的商品列表。
   * @param params 分页和可选的关键词、状态。
   * @returns 分页的商品结果。
   */
  list(params: AdminProductFilters = { page: 1, page_size: 20 }) {
    return request<PageResult<Product>>(`/api/admin/products?${buildQuery(params)}`);
  },

  // Management detail can load non-deleted products regardless of status.
  detail(id: string) {
    return request<Product>(`/api/admin/products/${id}`);
  },

  // Create a draft product from the modal form.
  create(payload: ProductPayload) {
    return request<Product>("/api/admin/products", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },

  // Partial update; omitted fields are left unchanged by the backend service.
  update(id: string, payload: Partial<ProductPayload>) {
    return request<Product>(`/api/admin/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
  },

  // Make the product visible to C-end visitors.
  publish(id: string) {
    return request<MutationResult>(`/api/admin/products/${id}/publish`, {
      method: "POST"
    });
  },

  // Hide the product without deleting its history.
  offline(id: string) {
    return request<MutationResult>(`/api/admin/products/${id}/offline`, {
      method: "POST"
    });
  },

  /**
   * 执行商品软删除。
   * @param id 商品 ID。
   * @returns 操作结果。
   */
  remove(id: string) {
    return request<MutationResult>(`/api/admin/products/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  /**
   * 变更商品负责人。
   * @param id 商品 ID。
   * @param ownerAdminId 启用的普通管理员 ID。
   * @returns 操作结果。
   */
  assignOwner(id: string, ownerAdminId: string) {
    return request<MutationResult>(`/api/admin/products/${encodeURIComponent(id)}/assign-owner`, {
      method: "POST",
      body: JSON.stringify({ owner_admin_id: ownerAdminId })
    });
  },

  /**
   * 上传商品封面并取得业务服务返回的静态地址。
   * @param file 封面图文件。
   * @returns 新封面 URL。
   */
  uploadCover(file: File) {
    const body = new FormData();
    body.set("file_type", "cover");
    body.set("file", file);
    return request<{ url: string }>("/api/admin/uploads", { method: "POST", body });
  },

  /**
   * 上传源文档并转换为可编辑的 Markdown。
   * @param id 商品 ID。
   * @param file PDF 或 Word 源文件。
   * @returns 转换文本和已保存的源文件地址。
   */
  convertDocument(id: string, file: File) {
    const body = new FormData();
    body.set("file", file);
    return request<{ markdown: string; file_url: string }>(`/api/admin/products/${encodeURIComponent(id)}/convert-document`, {
      method: "POST",
      body
    });
  }
};
