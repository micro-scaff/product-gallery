"use client";

/** 从商品详情建立咨询，或用当前业务身份只读查看既有会话。 */
import { MessageOutlined, SendOutlined } from "@ant-design/icons";
import { Alert, Button, Drawer, Input } from "antd";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { clientProductsApi, type ChatBinding, type FlowTalkMessagePage, type Product } from "../api";
import { money } from "../pages/format";
import styles from "../pages/gallery.module.css";
import { RequestError } from "../request";
import { getStoredClientSession, getVisitorDeviceId, subscribeClientSession } from "../request/client-session";
import { consultationMessageAttempt, getRememberedConsultation, rememberConsultation, subscribeConsultationHistory } from "../request/consultation-history";

type ChatMessage = {
  id: number;
  mine: boolean;
  text: string;
};

type ConsultationProps = {
  productId: string;
  product?: Product;
  historyOnly: boolean;
};

type PanelProps = ConsultationProps & {
  actorId: string | undefined;
  rememberedChatId: string | undefined;
};

/**
 * 读取当前业务账号，用于区分访客和不同登录身份的抽屉状态。
 * @returns 当前账号 ID，匿名时返回 undefined。
 */
function currentActorId() {
  return getStoredClientSession()?.actor_id;
}

/**
 * 提供与服务端首屏一致的未加载标记。
 * @returns 浏览器存储尚未就绪时返回 undefined。
 */
function unavailableSnapshot() {
  return undefined;
}

/**
 * 合并已加载的历史和已发送消息，以消息 ID 去重。
 * @param current 本地已显示的消息。
 * @param incoming 接口刚返回的消息，含本轮发送结果。
 * @returns 时间升序的消息，内容一致时复用当前数组。
 */
function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map(current.map(item => [item.id, item]));
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  const sorted = Array.from(byId.values()).sort((left, right) => left.id - right.id);
  const sameMessages = sorted.length === current.length && sorted.every((item, index) => item.id === current[index].id && item.mine === current[index].mine && item.text === current[index].text);
  return sameMessages ? current : sorted;
}

/**
 * 将服务端消息转换为抽屉使用的文本和发送方向。
 * @param page 当前咨询身份可读取的一页消息。
 * @returns 可合并到现有历史的消息列表。
 */
function displayMessages(page: FlowTalkMessagePage & { actor_id: number }): ChatMessage[] {
  return (page.items ?? []).map(item => ({ id: item.id, mine: item.sender_id === page.actor_id, text: item.content?.text || "非文本消息" }));
}

/**
 * 按当前身份启用咨询入口。历史标记只用作查询索引，切换身份时丢弃本页已读内容。
 * @param props 商品 ID、展示信息和当前是否只能查看历史。
 * @returns 咨询入口；只读场景下未曾打开过咨询时为空。
 */
export function ProductConsultation({ productId, product, historyOnly }: ConsultationProps) {
  const actorId = useSyncExternalStore(subscribeClientSession, currentActorId, unavailableSnapshot);
  const rememberedChatId = useSyncExternalStore(subscribeConsultationHistory, () => getRememberedConsultation(productId), unavailableSnapshot);
  if (historyOnly && !rememberedChatId) {
    return null;
  }

  return (
    <ConsultationPanel
      key={`${productId}:${actorId ?? "visitor"}`}
      productId={productId}
      product={product}
      historyOnly={historyOnly}
      actorId={actorId}
      rememberedChatId={rememberedChatId}
    />
  );
}

/**
 * 建立会话或授权读取历史，并在抽屉开启期间同步最近消息。
 * @param props 当前产品、身份和本地保存的历史入口。
 * @returns 支持键盘操作和保持失败草稿的咨询抽屉。
 */
function ConsultationPanel({ productId, product, historyOnly, actorId, rememberedChatId }: PanelProps) {
  const [open, setOpen] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [sending, setSending] = useState(false);
  const [readOnly, setReadOnly] = useState(historyOnly);
  const [binding, setBinding] = useState<ChatBinding | null>(null);
  const [deviceId, setDeviceId] = useState<string>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [startError, setStartError] = useState("");
  const [sendError, setSendError] = useState("");
  const [historyError, setHistoryError] = useState(false);
  const [olderCursor, setOlderCursor] = useState<number>();
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [earlierError, setEarlierError] = useState(false);
  const historyRef = useRef<HTMLUListElement>(null);
  const scrollBeforePrepend = useRef<{ height: number; top: number } | undefined>(undefined);
  const pendingMessage = useRef<ReturnType<typeof consultationMessageAttempt> | undefined>(undefined);
  const stickToBottom = useRef(true);
  const chatId = binding?.id;
  const canSend = !readOnly && binding?.status === "open";
  const productTitle = product?.title || binding?.product_title_snapshot;

  useEffect(() => {
    if (!open || !chatId || !deviceId) {
      return;
    }

    let active = true;
    let pending = false;

    /**
     * 读取最近消息，避免轮询重叠或用旧身份更新历史。
     * @returns 本轮历史请求结束时兑现。
     */
    async function refreshMessages() {
      if (!chatId || !deviceId || pending || actorId !== currentActorId()) {
        return;
      }

      pending = true;
      try {
        const page = await clientProductsApi.listChatMessages(chatId, deviceId);
        if (active && actorId === currentActorId()) {
          if (page.can_send === false) {
            setReadOnly(true);
          }
          setMessages(current => mergeMessages(current, displayMessages(page)));
          if (page.items?.length) {
            setOlderCursor(current => current ?? (page.has_more ? page.next_before_id : 0));
          }
          setHistoryError(false);
        }
      } catch (error) {
        if (active && actorId === currentActorId()) {
          if (error instanceof RequestError && (error.status === 401 || error.status === 404)) {
            setMessages([]);
            setBinding(null);
            setOlderCursor(undefined);
            setReadOnly(true);
            setHistoryError(false);
            setStartError("当前身份无法查看这段咨询记录。");
          } else {
            setHistoryError(true);
          }
        }
      } finally {
        pending = false;
      }
    }

    void refreshMessages();
    const timer = window.setInterval(() => void refreshMessages(), 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [actorId, chatId, deviceId, open]);

  useEffect(() => {
    const stream = historyRef.current;
    if (!stream || !open) {
      return;
    }
    const before = scrollBeforePrepend.current;
    if (before) {
      scrollBeforePrepend.current = undefined;
      stream.scrollTop = before.top + stream.scrollHeight - before.height;
    } else if (stickToBottom.current) {
      stream.scrollTop = stream.scrollHeight;
    }
  }, [loadingEarlier, messages, open]);

  /**
   * 按游标加载更早一页，保留阅读位置和已同步的最新消息。
   * @returns 本轮历史请求结束时兑现，失败可使用原游标重试。
   */
  async function loadEarlier() {
    if (!chatId || !deviceId || !olderCursor || loadingEarlier || actorId !== currentActorId()) {
      return;
    }
    setLoadingEarlier(true);
    setEarlierError(false);
    try {
      const page = await clientProductsApi.listChatMessages(chatId, deviceId, olderCursor);
      if (actorId !== currentActorId()) {
        return;
      }
      const stream = historyRef.current;
      if (stream) {
        stickToBottom.current = false;
        scrollBeforePrepend.current = { height: stream.scrollHeight, top: stream.scrollTop };
      }
      setMessages(current => mergeMessages(current, displayMessages(page)));
      setOlderCursor(page.has_more ? page.next_before_id : 0);
    } catch {
      if (actorId === currentActorId()) {
        setEarlierError(true);
      }
    } finally {
      setLoadingEarlier(false);
    }
  }

  /**
   * 仅在允许新咨询时创建会话。停聊或已下架时只读取已保存的历史索引。
   * @returns 抽屉进入已连接或可恢复状态时兑现。
   */
  async function startChat() {
    setOpen(true);
    if (binding || initializing) {
      return;
    }

    setInitializing(true);
    setStartError("");
    try {
      const currentDevice = deviceId ?? (await getVisitorDeviceId());
      if (actorId !== currentActorId()) {
        return;
      }

      setDeviceId(currentDevice);
      let chat: ChatBinding;
      if (historyOnly || readOnly) {
        if (!rememberedChatId) {
          return;
        }
        chat = await clientProductsApi.chatDetail(rememberedChatId, currentDevice);
      } else {
        chat = await clientProductsApi.createChat(productId, currentDevice);
      }
      if (actorId === currentActorId()) {
        setBinding(chat);
        rememberConsultation(productId, chat.id);
      }
    } catch (error) {
      if (actorId === currentActorId()) {
        if (error instanceof RequestError && (error.code === "CHAT_READ_ONLY" || error.code === "PRODUCT_NOT_FOUND")) {
          setReadOnly(true);
          setStartError(rememberedChatId ? "该商品暂不能咨询，可继续查看历史记录。" : "该商品暂不能咨询。");
        } else if (error instanceof RequestError && (error.status === 401 || error.status === 404)) {
          setStartError("当前身份无法查看这段咨询记录。");
        } else {
          setStartError(historyOnly ? "暂时无法读取咨询记录。" : "暂时无法连接商品咨询。");
        }
      }
    } finally {
      setInitializing(false);
    }
  }

  /**
   * 发送文本，保持重试标识且只展示服务端确认的消息。
   * @param event 咨询表单的提交事件。
   * @returns 本轮发送结束时兑现。
   */
  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending || !deviceId || !canSend || actorId !== currentActorId()) {
      return;
    }

    const attempt = consultationMessageAttempt(pendingMessage.current, text);
    pendingMessage.current = attempt;
    setSending(true);
    setSendError("");
    try {
      const result = await clientProductsApi.sendChatMessage(productId, deviceId, text, attempt.id);
      if (actorId !== currentActorId()) {
        return;
      }

      setBinding({
        ...result.chat,
        flow_talk_conversation_id: result.flow_talk_conversation_id || result.chat.flow_talk_conversation_id
      });
      rememberConsultation(productId, result.chat.id);
      stickToBottom.current = true;
      setMessages(current => mergeMessages(current, [{ id: result.message.id, mine: true, text: result.message.content?.text || text }]));
      pendingMessage.current = undefined;
      setDraft("");
    } catch (error) {
      if (actorId === currentActorId()) {
        const isClosed = error instanceof RequestError && (error.code === "CHAT_READ_ONLY" || error.code === "PRODUCT_NOT_FOUND" || error.status === 403);
        if (isClosed) {
          setReadOnly(true);
        }
        setSendError(isClosed ? "当前咨询已关闭，仍可查看历史记录。" : "消息暂时无法发送，草稿已保留。");
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {!readOnly || rememberedChatId ? (
        <Button
          type={historyOnly || readOnly ? "default" : "primary"}
          size="large"
          icon={<MessageOutlined aria-hidden="true" />}
          aria-expanded={open}
          onClick={() => void startChat()}>
          {historyOnly || readOnly ? "查看历史咨询" : "咨询商品"}
        </Button>
      ) : null}
      <Drawer
        open={open}
        title={historyOnly || readOnly ? "历史咨询" : "商品咨询"}
        placement="right"
        rootClassName={styles.chatDrawer}
        size="min(100vw, 28rem)"
        focusable={{ trap: true, focusTriggerAfterClose: true }}
        styles={{ body: { overflow: "hidden" } }}
        onClose={() => setOpen(false)}>
        <div className={styles.chatLayout}>
          {productTitle ? (
            <p className={styles.chatProduct}>
              <strong>{productTitle}</strong>
              {product?.price != null ? <span>{money(product.price)}</span> : null}
            </p>
          ) : null}

          {binding && Boolean(olderCursor) ? (
            <div className={styles.chatFeedback}>
              <Button
                loading={loadingEarlier}
                onClick={() => void loadEarlier()}>
                加载更早消息
              </Button>
              {earlierError ? (
                <p
                  className={styles.chatHint}
                  role="status">
                  暂时无法加载更早消息，请重试。
                </p>
              ) : null}
            </div>
          ) : null}

          <ul
            ref={historyRef}
            role="log"
            aria-label="咨询消息"
            className={styles.chatHistory}
            onScroll={event => {
              const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
              stickToBottom.current = scrollHeight - scrollTop - clientHeight < 40;
            }}>
            {messages.length === 0 && !startError ? <li className={styles.chatHint}>{initializing ? "正在读取咨询…" : canSend ? "可以发送一条消息，开始咨询商品。" : "暂无历史消息。"}</li> : null}
            {messages.map(item => (
              <li
                key={item.id}
                className={`${styles.chatBubble} ${item.mine ? styles.chatMine : ""}`}>
                <span className="sr-only">{item.mine ? "你：" : "商品顾问："}</span>
                {item.text}
              </li>
            ))}
          </ul>

          {startError ? (
            <div className={styles.chatFeedback}>
              <Alert
                showIcon
                type="warning"
                title={startError}
              />
              {!readOnly || rememberedChatId ? <Button onClick={() => void startChat()}>重新连接</Button> : null}
            </div>
          ) : null}
          {historyError ? (
            <p
              className={styles.chatHint}
              role="status">
              暂时无法同步咨询记录，正在重试。
            </p>
          ) : null}
          {binding && !canSend ? (
            <p
              className={styles.chatHint}
              role="status">
              当前咨询仅可查看历史记录。
            </p>
          ) : null}
          {sendError ? (
            <Alert
              showIcon
              type="error"
              title={sendError}
            />
          ) : null}
          {canSend ? (
            <form
              className={styles.messageForm}
              onSubmit={event => void sendMessage(event)}>
              <Input
                aria-label="咨询消息"
                className={styles.messageInput}
                placeholder="输入想咨询的问题"
                value={draft}
                disabled={sending}
                onChange={event => {
                  const value = event.target.value;
                  if (pendingMessage.current?.text !== value.trim()) {
                    pendingMessage.current = undefined;
                  }
                  setDraft(value);
                }}
              />
              <Button
                htmlType="submit"
                type="primary"
                className={styles.messageSend}
                icon={<SendOutlined aria-hidden="true" />}
                loading={sending}
                disabled={!draft.trim()}>
                发送
              </Button>
            </form>
          ) : null}
        </div>
      </Drawer>
    </>
  );
}
