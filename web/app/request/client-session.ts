/**
 * 保存展厅登录会话和匿名设备 ID，并为页面提供登录状态订阅。
 */

export type ClientSession = {
  token: string;
  actor_id: string;
  actor_type: "user";
  role: "user";
  expires_at: string;
};

const clientSessionKey = "product_gallery_client_session";
const visitorDeviceKey = "product_gallery_visitor_device";
const changeEvent = "product-gallery-client-session-change";
let visitorDevice: Promise<string> | undefined;

/**
 * 读取仍有效的展厅会话。
 * @returns 业务会话，未登录或会话无效时返回 null。
 */
export function getStoredClientSession(): ClientSession | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(clientSessionKey);
    if (!value) return null;
    const session = JSON.parse(value) as ClientSession | null;
    if (session?.actor_type === "user" && session.token && Date.parse(session.expires_at) > Date.now()) return session;
  } catch {
    return null;
  }
  return null;
}

/**
 * 保存当前设备会话并通知同一页面中的订阅者。
 * @param session 服务端签发的业务会话。
 * @returns 无返回值。
 */
export function saveClientSession(session: ClientSession): void {
  window.localStorage.setItem(clientSessionKey, JSON.stringify(session));
  window.dispatchEvent(new Event(changeEvent));
}

/**
 * 清除当前浏览器的展厅会话。
 * @returns 无返回值。
 */
export function clearClientSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(clientSessionKey);
  window.dispatchEvent(new Event(changeEvent));
}

/**
 * 订阅当前页面和同源浏览器标签中的登录状态变化。
 * @param listener 会话变化时通知的回调。
 * @returns 用于注销监听的函数。
 */
export function subscribeClientSession(listener: () => void): () => void {
  window.addEventListener(changeEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * 生成匿名业务关联 ID。指纹不可用时回退至本浏览器随机 ID。
 * @returns 用于关联游客浏览器的标识符。
 */
async function createVisitorDeviceId(): Promise<string> {
  try {
    const { default: fingerprint } = await import("@fingerprintjs/fingerprintjs");
    const agent = await fingerprint.load({ monitoring: false });
    return (await agent.get()).visitorId;
  } catch {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    return `visitor-${hex}`;
  }
}

/**
 * 读取或生成并持久化匿名设备 ID。多个页面调用共享首次生成过程。
 * @returns 当前浏览器的匿名设备 ID。
 */
export function getVisitorDeviceId(): Promise<string> {
  visitorDevice ??= (async () => {
    try {
      const stored = window.localStorage.getItem(visitorDeviceKey);
      if (stored) return stored;
    } catch {
      return createVisitorDeviceId();
    }
    const deviceId = await createVisitorDeviceId();
    try {
      window.localStorage.setItem(visitorDeviceKey, deviceId);
    } catch {
      // 存储受限时仍可在当前页面完成咨询。
    }
    return deviceId;
  })();
  return visitorDevice;
}
