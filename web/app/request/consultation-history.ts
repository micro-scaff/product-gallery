/** 在当前浏览器保存咨询入口和发送重试标识，消息内容始终由服务端验证后读取。 */
const consultationPrefix = "product_gallery_consultation:";
const consultationChange = "product-gallery-consultation-change";

type PendingMessage = { id: string; text: string };

/**
 * 读取浏览器上一次打开的商品会话编号。
 * @param productId 关联商品 ID。
 * @returns 用于定位历史的编号，缺少或无法访问本地存储时返回 undefined。
 */
export function getRememberedConsultation(productId: string): string | undefined {
  if (!productId || typeof window === "undefined") {
    return undefined;
  }
  try {
    return window.localStorage.getItem(consultationPrefix + productId) || undefined;
  } catch {
    return undefined;
  }
}

/**
 * 仅保存商品和会话的索引。会话内容由受保护的读取接口返回。
 * @param productId 关联商品 ID。
 * @param chatId 最近确认可访问的咨询会话 ID。
 * @returns 无返回值。
 */
export function rememberConsultation(productId: string, chatId: string): void {
  if (!productId || !chatId || typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(consultationPrefix + productId, chatId);
    window.dispatchEvent(new Event(consultationChange));
  } catch {
    // 受限浏览器仍可使用当前咨询，刷新后需要重新定位。
  }
}

/**
 * 监听同源标签或当前页面保存的咨询索引。
 * @param listener 索引变化时调用的回调。
 * @returns 解除监听的函数。
 */
export function subscribeConsultationHistory(listener: () => void): () => void {
  window.addEventListener(consultationChange, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(consultationChange, listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * 为第一次发送生成标识，重试未修改的正文时复用该标识。
 * @param previous 上一次尚未确认送达的消息，可为空。
 * @param text 本次要发送的正文。
 * @returns 维护正文与请求标识关联的记录。
 */
export function consultationMessageAttempt(previous: PendingMessage | undefined, text: string): PendingMessage {
  if (previous?.text === text) {
    return previous;
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return { id, text };
}
