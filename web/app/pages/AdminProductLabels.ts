/**
 * 管理商品列表与详情共用的生命周期和咨询策略文案。
 */
import type { Product } from "../api";

export const productStatuses: Record<Product["status"], { label: string; color: string }> = {
  draft: { label: "草稿", color: "default" },
  published: { label: "已上架", color: "success" },
  offline: { label: "已下架", color: "warning" },
  deleted: { label: "已删除", color: "default" }
};

export const productChatPolicies: Record<Product["chat_policy"], string> = {
  inherit: "继承系统设置",
  enabled: "开启",
  disabled: "关闭"
};
