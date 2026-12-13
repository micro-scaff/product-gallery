/** 在 Next.js 服务端页面读取业务接口的首屏数据和 HTTP 状态。 */

type ServerEnvelope<T> = {
  data?: T;
  error?: {
    code: string;
    message: string;
  };
};

const serverTimeoutMs = 5000;

/**
 * 序列化服务端业务接口的查询参数。
 * @param params 过滤条件和分页等参数，省略未设置的值。
 * @returns 不含前导问号的查询字符串。
 */
export function serverQuery(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  });
  return query.toString();
}

type ServerResult<T> = { data: T; ok: true } | { status: number; ok: false };

/**
 * 获取不缓存的首屏数据，保留 HTTP 状态以区分不存在和暂时无法连接。
 * @param path 业务接口的相对路径和查询参数。
 * @returns 成功数据或失败状态。请求超时和网络故障使用状态 0。
 */
export async function serverRequestResult<T>(path: string): Promise<ServerResult<T>> {
  const apiBase = process.env.PRODUCT_GALLERY_API_BASE || process.env.NEXT_PUBLIC_API_BASE || "http://localhost:18080";
  try {
    const response = await fetch(`${apiBase.replace(/\/+$/, "")}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(serverTimeoutMs)
    });
    const payload = (await response.json().catch(() => ({}))) as ServerEnvelope<T>;
    if (!response.ok || payload.error || payload.data == null) {
      return { ok: false, status: response.status };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, status: 0 };
  }
}

/**
 * 获取首屏数据，沿用已有列表页面使用的可空返回值。
 * @param path 业务接口的相对路径和查询参数。
 * @returns 业务数据，当前无法取得时返回 null。
 */
export async function serverRequest<T>(path: string): Promise<T | null> {
  const result = await serverRequestResult<T>(path);
  return result.ok ? result.data : null;
}
