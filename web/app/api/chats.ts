/**
 * 管理后台聊天绑定、消息收发和会话状态接口。
 */
import { buildQuery, request } from "../request";
import type { ChatBinding, FlowTalkMessage, PageResult } from "./types";

export type AdminChatBinding = ChatBinding & {
  last_message?: string;
  last_message_preview?: string;
  unread_count?: number;
  last_read_message_id?: number;
  can_send?: boolean;
};

type AdminChatMessages = {
  items: FlowTalkMessage[];
  actor_id: number;
  can_send?: boolean;
  next_before_id?: number;
  has_more?: boolean;
};

export const chatsApi = {
  /**
   * 获取当前管理员有权查看的业务会话。
   * @param params 分页页码和每页数量。
   * @returns 分页会话及可用的状态信息。
   */
  list(params = { page: 1, page_size: 20 }) {
    return request<PageResult<AdminChatBinding>>(`/api/admin/chats?${buildQuery(params)}`);
  },

  /**
   * 获取会话和商品上下文。
   * @param id 业务会话 ID。
   * @returns 当前会话。
   */
  detail(id: string) {
    return request<AdminChatBinding>(`/api/admin/chats/${encodeURIComponent(id)}`);
  },

  /**
   * 通过产品服务读取当前会话的 Flow Talk 历史消息。
   * @param id 业务会话 ID。
   * @param beforeId 可选分页边界，只读取此消息之前的记录。
   * @returns 消息分页和接待管理员的 Flow Talk 身份。
   */
  listMessages(id: string, beforeId?: number) {
    const query = buildQuery({ before_id: beforeId });
    return request<AdminChatMessages>(`/api/admin/chats/${encodeURIComponent(id)}/messages${query ? "?" + query : ""}`);
  },

  /**
   * 通过业务权限核验后发送一条回复。
   * @param id 业务会话 ID。
   * @param text 回复文本。
   * @param clientMessageId 客户端生成的重试标识。
   * @returns Flow Talk 已确认的消息。
   */
  sendMessage(id: string, text: string, clientMessageId: string) {
    return request<FlowTalkMessage>(`/api/admin/chats/${encodeURIComponent(id)}/messages`, {
      method: "POST",
      body: JSON.stringify({ text, client_msg_id: clientMessageId })
    });
  },

  /**
   * 标记截至指定消息的历史为已读。
   * @param id 业务会话 ID。
   * @param lastReadMessageId 当前已经读到的消息 ID。
   * @returns 操作结果。
   */
  markRead(id: string, lastReadMessageId: number) {
    return request<{ ok: boolean }>(`/api/admin/chats/${encodeURIComponent(id)}/read`, {
      method: "POST",
      body: JSON.stringify({ last_read_message_id: lastReadMessageId })
    });
  },

  /**
   * 将会话移交给另一位管理员。
   * @param id 业务会话 ID。
   * @param receiverAdminId 新接待管理员 ID。
   * @returns 更新后的会话。
   */
  transfer(id: string, receiverAdminId: string) {
    return request<{ ok: boolean }>(`/api/admin/chats/${encodeURIComponent(id)}/transfer`, {
      method: "POST",
      body: JSON.stringify({ receiver_admin_id: receiverAdminId })
    });
  }
};
