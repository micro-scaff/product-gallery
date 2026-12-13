/** 验证公网与私网 Next.js 进程的路由隔离。 */
import { unstable_doesMiddlewareMatch } from "@/node_modules/next/experimental/testing/server";
import { config, proxy } from "@/proxy";

afterEach(() => vi.unstubAllEnvs());

it.each(["/admin", "/admin/products", "/api/client/products", "/login", "/profile"])("公网进程拒绝 %s，私网继续处理", url => {
  expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(true);

  vi.stubEnv("PRODUCT_GALLERY_PUBLIC_ONLY", "1");
  expect(proxy().status).toBe(404);

  vi.stubEnv("PRODUCT_GALLERY_PUBLIC_ONLY", "0");
  expect(proxy().headers.get("x-middleware-next")).toBe("1");
});

it.each(["/", "/products", "/products/prd_fixture", "/gallery-technology.webp"])("商品浏览路径 %s 交给现有路由", url => {
  expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(false);
});
