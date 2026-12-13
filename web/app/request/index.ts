/**
 * 统一业务请求、管理端与展厅会话以及 API 响应错误。
 */
import { clearClientSession, getStoredClientSession } from "./client-session";
import { clearStoredAdminAuth, getStoredAdminSession } from "./session";

export type ApiEnvelope<T> = {
  data?: T;
  error?: {
    code: string;
    message: string;
  };
};

export type RequestOptions = RequestInit & {
  /**
   * Whether to prepend the Product Gallery business API origin.
   * Keep this enabled for normal API calls; disable only for absolute URLs.
   */
  withBaseUrl?: boolean;
  /**
   * 登录或匿名业务接口可显式禁用会话请求头。
   */
  skipAuth?: boolean;
};

export class RequestError extends Error {
  code: string;
  status: number;

  /**
   * 保留服务端错误语义供表单和页面处理。
   * @param message 用户可读的错误消息。
   * @param code 业务错误码。
   * @param status HTTP 状态码，未收到 HTTP 响应时为 0。
   */
  constructor(message: string, code = "REQUEST_ERROR", status = 0) {
    super(message);
    this.name = "RequestError";
    this.code = code;
    this.status = status;
  }
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:18080";
const staticPathBase = "http://local.invalid";

/**
 * 将服务端返回的静态路径解析成浏览器可加载的资源地址。
 * @param value 接口返回的绝对地址或以 /static/ 开头的路径。
 * @returns 可用于媒体展示的 HTTP(S) 地址或同源静态路径，输入无效时返回 undefined。
 */
export function publicAssetUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    if (value.startsWith("/static/")) {
      const base = API_BASE || staticPathBase;
      const url = new URL(value, base);
      if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.pathname.startsWith("/static/") || /%2f|%5c/i.test(url.pathname)) {
        return undefined;
      }
      return API_BASE ? url.href : `${url.pathname}${url.search}${url.hash}`;
    }
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 将业务路径解析为请求 URL。
 * @param path API 路径或调用方指定的绝对 URL。
 * @param withBaseUrl 是否为相对路径补业务服务来源。
 * @returns 实际请求地址。
 */
function resolveUrl(path: string, withBaseUrl = true) {
  if (!withBaseUrl || /^https?:\/\//.test(path)) {
    return path;
  }
  return `${API_BASE}${path}`;
}

/**
 * 设置 JSON 默认请求头，并按业务路径使用对应会话。
 * @param init 请求选项。
 * @param audience 当前 API 所属的登录端。
 * @returns 可传给 fetch 的请求头。
 */
function normalizeHeaders(init: RequestInit, audience: "admin" | "client" | undefined) {
  const headers = new Headers(init?.headers);
  const session = audience === "admin" ? getStoredAdminSession() : audience === "client" ? getStoredClientSession() : null;

  // FormData must let the browser set boundary automatically.
  if (!(init?.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (session?.token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${session.token}`);
  }

  return headers;
}

/**
 * 序列化分页和筛选参数。
 * @param params 查询参数，undefined 不写入结果。
 * @returns URL 查询字符串，无前导问号。
 */
export function buildQuery(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  });
  return query.toString();
}

/**
 * 请求业务 API 并解开约定的 data 或 error 响应。
 * @param path 相对业务路径或明确指定的请求地址。
 * @param options 请求选项和会话选择开关。
 * @returns 业务数据，失败时抛出 RequestError。
 */
export async function request<T>(path: string, { withBaseUrl = true, skipAuth = false, ...init }: RequestOptions = {}): Promise<T> {
  const businessPath = !withBaseUrl || skipAuth ? "" : path;
  const audience = businessPath.startsWith("/api/admin/") ? "admin" : businessPath.startsWith("/api/client/") ? "client" : undefined;
  const headers = normalizeHeaders(init, audience);
  let response: Response;

  try {
    response = await fetch(resolveUrl(path, withBaseUrl), {
      ...init,
      headers
    });
  } catch {
    throw new RequestError("网络连接失败，请确认服务是否已启动", "NETWORK_ERROR");
  }

  const payload = (await response.json().catch(() => ({}))) as ApiEnvelope<T>;

  if (!response.ok || payload.error) {
    if (response.status === 401) {
      const authorization = headers.get("Authorization");
      if (audience === "client" && authorization === `Bearer ${getStoredClientSession()?.token}`) {
        clearClientSession();
      }
      if (audience === "admin" && path !== "/api/admin/auth/login" && authorization === `Bearer ${getStoredAdminSession()?.token}`) {
        clearStoredAdminAuth();
        if (typeof window !== "undefined" && window.location.pathname !== "/admin/login") {
          window.location.replace("/admin/login");
        }
      }
    }
    throw new RequestError(payload.error?.message ?? "请求失败", payload.error?.code ?? "HTTP_ERROR", response.status);
  }

  return payload.data as T;
}
