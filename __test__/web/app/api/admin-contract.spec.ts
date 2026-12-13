/**
 * 验证后台筛选、商品文档转换和咨询操作通过业务接口发送正确的参数。
 */
import { adminsApi, chatsApi, adminProductsApi, usersApi } from "@/app/api";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * 根据请求记录构造可检查的 URL 和请求参数。
 * @returns 最近一次请求的结构化参数。
 */
function requestCall() {
  const [input, init] = fetchMock.mock.calls.at(-1) ?? [];
  return { url: new URL(String(input)), init };
}

/**
 * 构造业务服务成功响应。
 * @param data 返回给真实请求封装的业务数据。
 * @returns 已包裹的 HTTP 响应。
 */
function successfulResponse(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

it("向商品列表提交关键词、状态和当前页", async () => {
  fetchMock.mockResolvedValue(successfulResponse({ items: [], total: 0, page: 2, page_size: 20 }));
  await adminProductsApi.list({ page: 2, page_size: 20, keyword: "桌椅 & 家居", status: "draft" });
  const { url } = requestCall();
  expect(url.pathname).toBe("/api/admin/products");
  expect(Object.fromEntries(url.searchParams)).toEqual({ page: "2", page_size: "20", keyword: "桌椅 & 家居", status: "draft" });
});

it("向用户列表同时提交关键词和账号状态", async () => {
  fetchMock.mockResolvedValue(successfulResponse({ items: [], total: 0, page: 1, page_size: 20 }));
  await usersApi.list({ page: 1, page_size: 20, keyword: "usr_1", status: "disabled" });
  const { url } = requestCall();
  expect(url.pathname).toBe("/api/admin/users");
  expect(url.searchParams.get("keyword")).toBe("usr_1");
  expect(url.searchParams.get("status")).toBe("disabled");
});

it("用 FormData 上传商品源文件并消费 Markdown 结果", async () => {
  const file = new File(["%PDF"], "manual.pdf", { type: "application/pdf" });
  fetchMock.mockResolvedValue(successfulResponse({ markdown: "# 说明", file_url: "/static/document/manual.pdf" }));
  const result = await adminProductsApi.convertDocument("prd_1", file);
  const { url, init } = requestCall();
  expect(url.pathname).toBe("/api/admin/products/prd_1/convert-document");
  expect(init?.method).toBe("POST");
  expect((init?.body as FormData).get("file")).toEqual(file);
  expect(new Headers(init?.headers).has("Content-Type")).toBe(false);
  expect(result.markdown).toBe("# 说明");
});

it("商品文档转换失败时继续返回原有业务错误", async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: "CONVERSION_FAILED", message: "扫描版无法提取文本" } }), { status: 400 }));
  await expect(adminProductsApi.convertDocument("prd_1", new File(["%PDF"], "scan.pdf"))).rejects.toMatchObject({
    code: "CONVERSION_FAILED",
    message: "扫描版无法提取文本"
  });
});

it("向业务服务发送回复时带上可重试的客户端消息 ID", async () => {
  fetchMock.mockResolvedValue(successfulResponse({ id: 112 }));
  await chatsApi.sendMessage("chat_1", "您好", "request_001");
  const { url, init } = requestCall();
  expect(url.pathname).toBe("/api/admin/chats/chat_1/messages");
  expect(init?.method).toBe("POST");
  expect(JSON.parse(String(init?.body))).toEqual({ text: "您好", client_msg_id: "request_001" });
});

it("读取早期历史和标记已读都使用同一业务会话", async () => {
  fetchMock.mockResolvedValueOnce(successfulResponse({ items: [], actor_id: 3 }));
  fetchMock.mockResolvedValueOnce(successfulResponse({ ok: true }));
  await chatsApi.listMessages("chat_1", 17);
  const first = requestCall();
  expect(first.url.pathname).toBe("/api/admin/chats/chat_1/messages");
  expect(first.url.searchParams.get("before_id")).toBe("17");
  await chatsApi.markRead("chat_1", 24);
  const second = requestCall();
  expect(second.url.pathname).toBe("/api/admin/chats/chat_1/read");
  expect(JSON.parse(String(second.init?.body))).toEqual({ last_read_message_id: 24 });
});

it("管理员重置密码请求保留既有业务字段", async () => {
  fetchMock.mockResolvedValue(successfulResponse({ ok: true }));
  await adminsApi.resetPassword("admin_foo", "test-password");
  const { url, init } = requestCall();
  expect(url.pathname).toBe("/api/admin/admins/admin_foo/reset-password");
  expect(JSON.parse(String(init?.body))).toEqual({ password: "test-password" });
});
