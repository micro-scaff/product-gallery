"use client";

/** 提示正在提交展厅查询，避免连续触发相同请求。 */
import { useFormStatus } from "react-dom";
import styles from "../pages/gallery.module.css";

/**
 * 读取上层目录表单的提交状态。
 * @returns 查询按钮及其加载状态。
 */
export function CatalogSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      className={styles.action}
      type="submit"
      disabled={pending}>
      {pending ? "查询中…" : "查询"}
    </button>
  );
}
