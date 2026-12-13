/**
 * 管理端咨询会话、历史消息和回复操作。
 */
"use client";

import { ArrowLeftOutlined, CommentOutlined, ReloadOutlined, SendOutlined, SwapOutlined } from "@ant-design/icons";
import { Alert, App, Button, Empty, Input, Modal, Pagination, Select, Skeleton, Space, Tag } from "antd";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { adminsApi, chatsApi, type Admin, type FlowTalkMessage } from "../api";
import type { AdminChatBinding } from "../api/chats";
import { getStoredAdminRole } from "../request/session";
import { useAdminCollection } from "./AdminCollection";
import { WorkspaceHeader } from "./WorkspaceHeader";

type ChatStream = {
  chatId: string;
  items: FlowTalkMessage[];
  actorId: number;
  canSend: boolean;
  nextBeforeId?: number;
  hasMore: boolean;
};

const chatStates = {
  open: { label: "进行中", color: "success" },
  readonly: { label: "只读", color: "warning" },
  closed: { label: "已关闭", color: "default" }
};

const compactChatQuery = "(max-width: 760px)";

/**
 * 订阅聊天区的响应式显示模式。
 * @param notify 视口模式变化时调用。
 * @returns 取消视口变化订阅的函数。
 */
function subscribeCompactChat(notify: () => void) {
  const media = window.matchMedia(compactChatQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

/**
 * 读取当前视口是否使用单列会话视图。
 * @returns 紧凑视口返回真。
 */
function getCompactChat() {
  return window.matchMedia(compactChatQuery).matches;
}

/**
 * 展示按权限筛选的会话，并通过业务服务器读取和回复消息。
 * @returns 响应式咨询工作台。
 */
export default function AdminChatsPage() {
  const { message } = App.useApp();
  const compact = useSyncExternalStore(subscribeCompactChat, getCompactChat, () => true);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string>();
  const [mobileDetail, setMobileDetail] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [stream, setStream] = useState<ChatStream>();
  const [streamError, setStreamError] = useState("");
  const [sendingChat, setSendingChat] = useState<string>();
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [revision, setRevision] = useState(0);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferChat, setTransferChat] = useState<AdminChatBinding>();
  const [transferTarget, setTransferTarget] = useState<string>();
  const [transferAdmins, setTransferAdmins] = useState<Admin[]>([]);
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState("");
  const streamRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<Record<string, number>>({});
  const retryRef = useRef<Record<string, { text: string; id: string }>>({});
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const detailHeadingRef = useRef<HTMLHeadingElement>(null);
  const scrollToLatest = useRef(true);
  const load = useCallback(() => chatsApi.list({ page, page_size: 20 }), [page]);
  const collection = useAdminCollection(load);
  const { refresh } = collection;
  const chats = collection.data?.items ?? [];
  const selected = chats.find(chat => chat.id === selectedId);
  const showMobileDetail = mobileDetail && Boolean(selected);
  const visibleChatId = !compact || showMobileDetail ? selected?.id : undefined;
  const activeStream = stream?.chatId === visibleChatId ? stream : undefined;
  const canSend = Boolean(activeStream && activeStream.canSend && selected?.can_send !== false && selected?.status === "open" && !streamError);
  const isSuper = getStoredAdminRole() === "super_admin";

  useEffect(() => {
    const viewport = window.visualViewport;
    const panel = streamRef.current?.closest<HTMLElement>(".admin-chat-shell");
    if (!compact || !showMobileDetail || !viewport || !panel) {
      return;
    }

    /**
     * 在软键盘或旋转改变可视区域时调整消息区与回复区的总高度。
     * @returns 无返回值。
     */
    function syncViewportHeight() {
      panel?.style.setProperty("--admin-chat-viewport", `${viewport?.height}px`);
    }

    syncViewportHeight();
    viewport.addEventListener("resize", syncViewportHeight);
    return () => {
      viewport.removeEventListener("resize", syncViewportHeight);
      panel.style.removeProperty("--admin-chat-viewport");
    };
  }, [compact, showMobileDetail]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!document.hidden) {
        refresh();
      }
    }, 7000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  useEffect(() => {
    if (!visibleChatId) {
      return;
    }
    const id = visibleChatId;
    let current = true;
    let syncing = false;

    /**
     * 刷新当前会话最新消息并保留已加载的较早记录。
     * @returns 本轮同步结束时兑现。
     */
    async function sync() {
      if (syncing) {
        return;
      }
      syncing = true;
      try {
        const response = await chatsApi.listMessages(id);
        if (!current) {
          return;
        }
        const items = response.items ?? [];
        setStream(previous => {
          const sameChat = previous?.chatId === id ? previous : undefined;
          return {
            chatId: id,
            items: sortMessages([...(sameChat?.items ?? []), ...items]),
            actorId: response.actor_id,
            canSend: response.can_send ?? true,
            nextBeforeId: sameChat?.nextBeforeId ?? response.next_before_id,
            hasMore: sameChat?.hasMore ?? Boolean(response.has_more)
          };
        });
        setStreamError("");
        const lastId = items.reduce((highest, item) => Math.max(highest, item.id), 0);
        if (!document.hidden && lastId > (readRef.current[id] ?? 0)) {
          const previousRead = readRef.current[id] ?? 0;
          readRef.current[id] = lastId;
          void chatsApi.markRead(id, lastId).catch(() => {
            if (readRef.current[id] === lastId) {
              readRef.current[id] = previousRead;
            }
          });
        }
      } catch (error) {
        if (current) {
          setStreamError(error instanceof Error ? error.message : "暂时无法读取消息。");
        }
      } finally {
        syncing = false;
      }
    }

    void sync();
    const interval = window.setInterval(() => {
      if (!document.hidden) {
        void sync();
      }
    }, 3000);
    return () => {
      current = false;
      window.clearInterval(interval);
    };
  }, [revision, visibleChatId]);

  useEffect(() => {
    const panel = streamRef.current;
    if (panel && scrollToLatest.current) {
      panel.scrollTop = panel.scrollHeight;
    }
  }, [activeStream?.items]);

  /**
   * 切换到指定会话，手机端把焦点移动到消息区。
   * @param chat 选中的业务会话。
   * @returns 无返回值。
   */
  function openChat(chat: AdminChatBinding) {
    setSelectedId(chat.id);
    setStreamError("");
    scrollToLatest.current = true;
    setMobileDetail(true);
    if (compact) {
      window.requestAnimationFrame(() => detailHeadingRef.current?.focus());
    }
  }

  /**
   * 返回紧凑视图的会话列表。
   * @returns 无返回值。
   */
  function backToChats() {
    setMobileDetail(false);
    window.requestAnimationFrame(() => listHeadingRef.current?.focus());
  }

  /**
   * 只在业务端确认送达后追加回复，失败时保留草稿和重试标识。
   * @returns 发送请求完成时兑现。
   */
  async function sendMessage() {
    if (!visibleChatId || !canSend || sendingChat) {
      return;
    }
    const chatId = visibleChatId;
    const text = drafts[chatId]?.trim();
    if (!text) {
      return;
    }
    const pending = retryRef.current[chatId];
    const clientMessageId = pending?.text === text ? pending.id : createMessageId();
    retryRef.current[chatId] = { text, id: clientMessageId };
    setSendingChat(chatId);
    try {
      const sent = await chatsApi.sendMessage(chatId, text, clientMessageId);
      delete retryRef.current[chatId];
      scrollToLatest.current = true;
      setStream(previous => (previous?.chatId === chatId ? { ...previous, items: sortMessages([...previous.items, sent]) } : previous));
      setDrafts(previous => (previous[chatId]?.trim() === text ? { ...previous, [chatId]: "" } : previous));
      collection.refresh();
    } catch (error) {
      message.error(error instanceof Error ? error.message : "发送失败，草稿已保留，可重试。");
    } finally {
      setSendingChat(undefined);
    }
  }

  /**
   * 补读更早的消息，并维持当前阅读位置。
   * @returns 历史分页完成时兑现。
   */
  async function loadEarlier() {
    if (!activeStream?.nextBeforeId || loadingEarlier) {
      return;
    }
    const { chatId, nextBeforeId } = activeStream;
    const panel = streamRef.current;
    const previousHeight = panel?.scrollHeight ?? 0;
    setLoadingEarlier(true);
    scrollToLatest.current = false;
    try {
      const response = await chatsApi.listMessages(chatId, nextBeforeId);
      setStream(previous =>
        previous?.chatId === chatId
          ? {
              ...previous,
              items: sortMessages([...(response.items ?? []), ...previous.items]),
              nextBeforeId: response.next_before_id,
              hasMore: Boolean(response.has_more)
            }
          : previous
      );
      window.requestAnimationFrame(() => {
        if (panel === streamRef.current && panel) {
          panel.scrollTop += panel.scrollHeight - previousHeight;
        }
      });
    } catch (error) {
      message.error(error instanceof Error ? error.message : "无法加载更早的消息。");
    } finally {
      setLoadingEarlier(false);
    }
  }

  /**
   * 打开会话转交表单并加载启用的管理员。
   * @param chat 需要转交的会话。
   * @returns 管理员选项加载完毕时兑现。
   */
  async function openTransfer(chat: AdminChatBinding) {
    setTransferChat(chat);
    setTransferTarget(undefined);
    setTransferError("");
    setTransferOpen(true);
    setTransferLoading(true);
    try {
      const accounts = await adminsApi.listActive();
      setTransferAdmins(accounts.filter(account => account.id !== chat.receiver_admin_id));
    } catch (error) {
      setTransferError(error instanceof Error ? error.message : "无法读取管理员。");
    } finally {
      setTransferLoading(false);
    }
  }

  /**
   * 将当前业务会话转交所选管理员。
   * @returns 转交请求完成时兑现。
   */
  async function transfer() {
    if (!transferChat || !transferTarget) {
      return;
    }
    setTransferring(true);
    try {
      await chatsApi.transfer(transferChat.id, transferTarget);
      setTransferOpen(false);
      collection.refresh();
      setRevision(number => number + 1);
      message.success("会话已转交");
    } catch (error) {
      setTransferError(error instanceof Error ? error.message : "会话转交失败。");
    } finally {
      setTransferring(false);
    }
  }

  return (
    <main className="workspace chat-workspace">
      <WorkspaceHeader
        title="咨询会话"
        action={
          <Button
            icon={<ReloadOutlined />}
            loading={collection.loading}
            onClick={() => {
              collection.refresh();
              setRevision(number => number + 1);
            }}>
            刷新会话
          </Button>
        }
      />
      {collection.error && (
        <Alert
          className="admin-inline-alert"
          title={collection.error}
          type="error"
          showIcon
        />
      )}
      <section
        className="admin-panel admin-chat-shell"
        data-mobile-detail={showMobileDetail}
        aria-label="咨询工作台">
        <aside className="admin-chat-list-pane">
          <h2
            className="admin-panel-heading"
            tabIndex={-1}
            ref={listHeadingRef}>
            会话列表
          </h2>
          {collection.loading && chats.length === 0 ? (
            <div
              className="admin-panel-body"
              aria-busy="true">
              <Skeleton active />
            </div>
          ) : chats.length === 0 ? (
            <Empty
              description="暂无咨询会话"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <ul className="admin-chat-list">
              {chats.map(chat => (
                <li key={chat.id}>
                  <button
                    type="button"
                    className="admin-chat-row"
                    aria-current={chat.id === visibleChatId ? "true" : undefined}
                    onClick={() => openChat(chat)}>
                    <CommentOutlined aria-hidden="true" />
                    <span>
                      <strong>{chat.product_title_snapshot}</strong>
                      <small>
                        {chat.user_id ? "注册用户" : "游客"} · {chat.last_message_preview ?? chat.last_message ?? chatStates[chat.status].label}
                      </small>
                      {chat.last_message_at && <small>{displayTime(chat.last_message_at)}</small>}
                    </span>
                    {Boolean(chat.unread_count) && <b aria-label={`${chat.unread_count} 条未读`}>{chat.unread_count}</b>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {Boolean(collection.data && collection.data.total > 20) && (
            <Pagination
              size="small"
              simple
              current={page}
              pageSize={20}
              total={collection.data?.total}
              onChange={next => {
                setPage(next);
                setSelectedId(undefined);
                setMobileDetail(false);
              }}
            />
          )}
        </aside>
        <div className="admin-chat-detail">
          {selected ? (
            <>
              <header className="admin-chat-detail-header">
                <div>
                  {compact && (
                    <Button
                      type="text"
                      icon={<ArrowLeftOutlined />}
                      onClick={backToChats}>
                      会话列表
                    </Button>
                  )}
                  <h2
                    ref={detailHeadingRef}
                    tabIndex={-1}>
                    {selected.product_title_snapshot}
                  </h2>
                  <p>
                    {selected.user_id ? "注册用户" : "游客"} · {selected.user_id ?? selected.visitor_device_id ?? "未知访客"}
                  </p>
                </div>
                <Space wrap>
                  <Tag color={chatStates[selected.status].color}>{chatStates[selected.status].label}</Tag>
                  {isSuper && (
                    <Button
                      icon={<SwapOutlined />}
                      onClick={() => void openTransfer(selected)}>
                      转交
                    </Button>
                  )}
                </Space>
              </header>
              {streamError && (
                <Alert
                  className="admin-chat-warning"
                  type="warning"
                  title={streamError}
                  showIcon
                />
              )}
              <div
                className="admin-chat-messages"
                ref={streamRef}
                role="log"
                aria-label="会话消息"
                onScroll={event => {
                  const panel = event.currentTarget;
                  scrollToLatest.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 80;
                }}>
                {activeStream?.hasMore && (
                  <Button
                    loading={loadingEarlier}
                    onClick={loadEarlier}>
                    加载更早的消息
                  </Button>
                )}
                {!activeStream && !streamError && (
                  <Skeleton
                    active
                    paragraph={{ rows: 2 }}
                  />
                )}
                {activeStream && activeStream.items.length === 0 && (
                  <Empty
                    description="暂无消息"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                  />
                )}
                {activeStream?.items.map(item => (
                  <div
                    className={item.sender_id === activeStream.actorId ? "admin-chat-message own" : "admin-chat-message"}
                    key={item.id}>
                    <span>{item.content.text || item.content.name || "非文本消息"}</span>
                    {item.sent_at && <small>{displayTime(item.sent_at)}</small>}
                  </div>
                ))}
              </div>
              <form
                className="admin-chat-composer"
                onSubmit={event => {
                  event.preventDefault();
                  void sendMessage();
                }}>
                <Input.TextArea
                  aria-label="回复内容"
                  placeholder={canSend ? "输入回复内容" : "当前会话暂不可回复"}
                  value={drafts[selected.id] ?? ""}
                  autoSize={{ minRows: 1, maxRows: 3 }}
                  maxLength={2000}
                  disabled={!canSend}
                  onChange={event => setDrafts(previous => ({ ...previous, [selected.id]: event.target.value }))}
                  onKeyDown={event => {
                    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void sendMessage();
                    }
                  }}
                />
                <Button
                  type="primary"
                  htmlType="submit"
                  icon={<SendOutlined />}
                  loading={sendingChat === selected.id}
                  disabled={!canSend || !drafts[selected.id]?.trim() || Boolean(sendingChat)}>
                  发送
                </Button>
              </form>
            </>
          ) : (
            <Empty
              description="选择左侧会话，查看消息或回复。"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          )}
        </div>
      </section>
      <Modal
        title="转交会话"
        open={transferOpen}
        confirmLoading={transferring}
        okButtonProps={{ disabled: !transferTarget }}
        okText="转交"
        cancelText="取消"
        onCancel={() => {
          if (!transferring) setTransferOpen(false);
        }}
        onOk={transfer}>
        {transferError && (
          <Alert
            className="admin-inline-alert"
            type="error"
            title={transferError}
          />
        )}
        <label htmlFor="chat-assignee">接待管理员</label>
        <Select
          id="chat-assignee"
          className="full-width"
          loading={transferLoading}
          value={transferTarget}
          options={transferAdmins.map(admin => ({ value: admin.id, label: admin.username }))}
          placeholder="选择新接待方"
          showSearch={{ optionFilterProp: "label" }}
          onChange={setTransferTarget}
        />
      </Modal>
    </main>
  );
}

/**
 * 合并轮询、历史和回复结果，按 Flow Talk 消息编号排序。
 * @param items 可以包含重复消息的结果。
 * @returns 去重后的有序消息。
 */
function sortMessages(items: FlowTalkMessage[]) {
  return Array.from(new Map(items.map(item => [item.id, item])).values()).sort((left, right) => left.id - right.id);
}

/**
 * 生成本次发送的唯一编号。
 * @returns 可复用于失败重试的客户端编号。
 */
function createMessageId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, "0")).join("");
}

/**
 * 将消息时间显示为中文日期和时分。
 * @param value Flow Talk 返回的时间。
 * @returns 本地时间文本，无效时间为空。
 */
function displayTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : date.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}
