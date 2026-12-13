/** 验证咨询发送重试和只存会话索引的浏览器持久化策略。 */
import { clientProductsApi } from "@/app/api/products";
import { consultationMessageAttempt, getRememberedConsultation, rememberConsultation, subscribeConsultationHistory } from "@/app/request/consultation-history";

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map();
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key)
      }
    })
  );
});

afterEach(() => vi.unstubAllGlobals());

it("同一咨询草稿重试沿用标识，变更正文或完成后重新发送使用新标识", () => {
  const first = consultationMessageAttempt(undefined, "请问规格");
  expect(consultationMessageAttempt(first, "请问规格")).toBe(first);
  expect(consultationMessageAttempt(first, "请问重量").id).not.toBe(first.id);
  expect(consultationMessageAttempt(undefined, "请问规格").id).not.toBe(first.id);
});

it("浏览器只保存商品与业务会话编号，并通知当前页面更新入口", () => {
  const listener = vi.fn();
  const unsubscribe = subscribeConsultationHistory(listener);
  expect(getRememberedConsultation("pd_1")).toBeUndefined();

  rememberConsultation("pd_1", "cht_1");
  expect(getRememberedConsultation("pd_1")).toBe("cht_1");
  expect(storage).toEqual(new Map([["product_gallery_consultation:pd_1", "cht_1"]]));
  expect(listener).toHaveBeenCalledOnce();
  unsubscribe();
});

it("读取历史时复用业务登录凭证，并让服务端拒绝不属于当前身份的入口", async () => {
  storage.set(
    "product_gallery_client_session",
    JSON.stringify({
      token: "user-session",
      actor_id: "usr_1",
      actor_type: "user",
      expires_at: "2099-01-01T00:00:00Z"
    })
  );
  const fetcher = vi
    .fn<(url: string, init: RequestInit) => Promise<Response>>()
    .mockResolvedValue(Response.json({ error: { code: "CHAT_NOT_FOUND", message: "会话不存在或无权访问" } }, { status: 404 }));
  vi.stubGlobal("fetch", fetcher);

  await expect(clientProductsApi.chatDetail("cht_1", "device-1")).rejects.toMatchObject({ status: 404, code: "CHAT_NOT_FOUND" });
  const [path, request] = fetcher.mock.calls[0];
  expect(path).toMatch(/\/api\/client\/chats\/cht_1\?visitor_device_id=device-1$/);
  expect(new Headers(request.headers).get("Authorization")).toBe("Bearer user-session");
  expect(request.method).toBeUndefined();
});

it("首次读取最近消息不发送游标，继续读取时提交服务端给出的 before_id", async () => {
  const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>().mockImplementation(async () =>
    Response.json({
      data: { items: [], actor_id: 8, has_more: true, next_before_id: 39 }
    })
  );
  vi.stubGlobal("fetch", fetcher);

  const firstPage = await clientProductsApi.listChatMessages("cht_1", "device-1");
  expect(firstPage.has_more).toBe(true);
  await clientProductsApi.listChatMessages("cht_1", "device-1", firstPage.next_before_id);

  const urls = fetcher.mock.calls.map(([url]) => new URL(url));
  expect(urls.map(url => url.pathname)).toEqual(["/api/client/chats/cht_1/messages", "/api/client/chats/cht_1/messages"]);
  expect(urls.map(url => url.searchParams.get("before_id"))).toEqual([null, "39"]);
  expect(urls.map(url => url.searchParams.get("visitor_device_id"))).toEqual(["device-1", "device-1"]);
});

it("发送及重试把相同的客户端消息标识交给服务端", async () => {
  const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>().mockImplementation(async () => Response.json({ data: {} }));
  vi.stubGlobal("fetch", fetcher);
  const attempt = consultationMessageAttempt(undefined, "请问规格");

  await clientProductsApi.sendChatMessage("pd_1", "device-1", attempt.text, attempt.id);
  await clientProductsApi.sendChatMessage("pd_1", "device-1", attempt.text, attempt.id);
  const payloads = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
  expect(payloads).toEqual(
    Array(2).fill({
      visitor_device_id: "device-1",
      text: "请问规格",
      client_msg_id: attempt.id
    })
  );
});
