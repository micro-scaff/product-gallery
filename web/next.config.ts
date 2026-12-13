/** 配置 Web 的日常构建和自包含发布产物。 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.PRODUCT_GALLERY_STANDALONE === "1" ? { output: "standalone" } : {})
};

export default nextConfig;
