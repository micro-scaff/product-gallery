/**
 * 在 Node 环境中执行仓库根目录下的 Web 镜像测试。
 */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url))
    }
  },
  test: {
    dir: fileURLToPath(new URL("../__test__/web/", import.meta.url)),
    globals: true,
    include: ["**/*.spec.{js,jsx,ts,tsx}"]
  }
});
