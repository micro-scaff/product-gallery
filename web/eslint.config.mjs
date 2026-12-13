/** 配置 Web 源码和仓库根目录的镜像测试检查。 */
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import React from "react";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["__test__/web/**/*.{js,jsx,ts,tsx}"],
    settings: { react: { version: React.version } },
    rules: { "@next/next/no-html-link-for-pages": "off" }
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "types/**",
    "next-env.d.ts"
  ])
]);

export default eslintConfig;
