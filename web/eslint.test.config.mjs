/**
 * 将 Web ESLint 规则用于仓库根的镜像测试，并在根目录运行时明确 React 版本。
 */
import React from "react";
import eslintConfig from "./eslint.config.mjs";

const eslintTestConfig = [
  ...eslintConfig,
  {
    files: ["__test__/web/**/*.{js,jsx,ts,tsx}"],
    settings: { react: { version: React.version } },
    rules: { "@next/next/no-html-link-for-pages": "off" }
  }
];

export default eslintTestConfig;
