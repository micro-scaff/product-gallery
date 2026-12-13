/** 验证公开页面首屏请求如何处理真实数据、商品不存在和后端不可达。 */
import { serverRequest, serverRequestResult } from "@/app/request/server";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("返回业务封装中的数据，首屏请求不缓存并设置超时", async () => {
  const fetchStub = vi.fn().mockResolvedValue(Response.json({ data: { title: "陶器" } }));
  vi.stubGlobal("fetch", fetchStub);

  await expect(serverRequestResult("/api/client/products/example")).resolves.toEqual({
    ok: true,
    data: { title: "陶器" }
  });
  expect(fetchStub).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/client\/products\/example$/),
    expect.objectContaining({
      cache: "no-store",
      signal: expect.any(AbortSignal)
    })
  );
});

it("保留商品不存在的 HTTP 状态，既有空值接口仍返回 null", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(() => Promise.resolve(Response.json({}, { status: 404 })))
  );

  await expect(serverRequestResult("/api/client/products/example")).resolves.toEqual({ ok: false, status: 404 });
  await expect(serverRequest("/api/client/products/example")).resolves.toBeNull();
});

it("后端暂时不可达时不把结果标记成商品不存在", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));

  await expect(serverRequestResult("/api/client/products/example")).resolves.toEqual({ ok: false, status: 0 });
});
