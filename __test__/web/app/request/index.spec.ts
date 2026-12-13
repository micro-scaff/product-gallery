/** 验证业务请求选择正确会话，以及过期响应只清理对应端。 */
import { publicAssetUrl, request } from "@/app/request";

const adminKey = "product_gallery_admin_auth";
const clientKey = "product_gallery_client_session";
let storage: Map<string, string>;
let redirect: ReturnType<typeof vi.fn>;

/**
 * 创建一次可供请求层解析的业务 HTTP 响应。
 * @param status HTTP 状态码。
 * @returns 带成功数据或错误封装的响应对象。
 */
function businessResponse(status = 200): Response {
  const payload = status === 200 ? { data: { ok: true } } : { error: { code: "UNAUTHORIZED", message: "未登录" } };
  return new Response(JSON.stringify(payload), { status });
}

/**
 * 模拟 fetch 并抓取发送给业务服务的请求头。
 * @param status 用于模拟该接口的状态码。
 * @returns 可检查请求路径与头部的 mock。
 */
function mockRequest(status = 200) {
  const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
  fetcher.mockImplementation(async () => businessResponse(status));
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

beforeEach(() => {
  storage = new Map([
    [
      adminKey,
      JSON.stringify({
        session: { token: "admin-session", role: "super_admin" }
      })
    ],
    [
      clientKey,
      JSON.stringify({
        token: "client-session",
        actor_type: "user",
        expires_at: "2099-01-01T00:00:00Z"
      })
    ]
  ]);
  redirect = vi.fn();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      removeItem: (key: string) => storage.delete(key)
    },
    dispatchEvent: vi.fn(),
    location: { pathname: "/admin/products", replace: redirect }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("同一浏览器的展厅和管理请求使用各自的 Bearer 凭证", async () => {
  const fetcher = mockRequest();
  await request("/api/admin/products");
  await request("/api/client/profile");
  expect(new Headers(fetcher.mock.calls[0][1].headers).get("Authorization")).toBe("Bearer admin-session");
  expect(new Headers(fetcher.mock.calls[1][1].headers).get("Authorization")).toBe("Bearer client-session");
});

it("访客、显式匿名请求和外部 URL 不接收后台凭证", async () => {
  const fetcher = mockRequest();
  await request("/api/client/captcha", { skipAuth: true });
  await request("https://external.invalid/api/admin/products");
  storage.delete(clientKey);
  await request("/api/client/products");
  expect(fetcher.mock.calls.map(([, init]) => new Headers(init.headers).has("Authorization"))).toEqual([false, false, false]);
});

it("展厅 401 仅清除展厅会话", async () => {
  mockRequest(401);
  await expect(request("/api/client/profile")).rejects.toMatchObject({
    status: 401
  });
  expect(storage.has(clientKey)).toBe(false);
  expect(storage.has(adminKey)).toBe(true);
  expect(redirect).not.toHaveBeenCalled();
});

it("后台 401 保留展厅会话并返回管理登录入口", async () => {
  mockRequest(401);
  await expect(request("/api/admin/products")).rejects.toMatchObject({
    status: 401
  });
  expect(storage.has(adminKey)).toBe(false);
  expect(storage.has(clientKey)).toBe(true);
  expect(redirect).toHaveBeenCalledWith("/admin/login");
});

it("匿名登录失败不会清除浏览器原有展厅会话", async () => {
  mockRequest(401);
  await expect(request("/api/client/auth/login", { skipAuth: true })).rejects.toMatchObject({ status: 401 });
  expect(storage.has(clientKey)).toBe(true);
});

it("只解析 HTTP 静态资源地址", () => {
  expect(publicAssetUrl("/static/avatar/file.webp")).toMatch(/^https?:\/\/[^/]+\/static\/avatar\/file\.webp$/);
  expect(publicAssetUrl("https://assets.invalid/cover.webp")).toBe("https://assets.invalid/cover.webp");
  expect(publicAssetUrl("data:text/html,invalid")).toBeUndefined();
});

it("同源部署保留静态路径并拒绝脱离静态目录的地址", async () => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_API_BASE", "");
  const sameOrigin = await import("@/app/request");
  const fetcher = mockRequest();

  await sameOrigin.request("/api/admin/products");
  expect(fetcher.mock.calls[0][0]).toBe("/api/admin/products");
  expect(sameOrigin.publicAssetUrl("/static/cover/%E9%99%B6%E5%99%A8.webp")).toBe("/static/cover/%E9%99%B6%E5%99%A8.webp");
  expect(sameOrigin.publicAssetUrl("/static/%2e%2e/api/private")).toBeUndefined();
  expect(sameOrigin.publicAssetUrl("/static/cover/%2fapi/private")).toBeUndefined();
  expect(sameOrigin.publicAssetUrl(String.raw`/static/cover/..\..\api\private`)).toBeUndefined();
});
