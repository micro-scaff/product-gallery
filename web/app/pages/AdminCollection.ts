/**
 * 为管理列表提供统一的分页请求、状态反馈和重新加载。
 */
import { useEffect, useReducer, useState } from "react";
import type { PageResult } from "../api";

type CollectionState<T> = {
  data?: PageResult<T>;
  loading: boolean;
  error: string;
};

/**
 * 按依赖变化获取最新一页结果，丢弃被筛选或路由变化替代的响应。
 * @param load 绑定当前分页和筛选条件的请求函数，调用方使用 useCallback 保持其稳定。
 * @returns 当前响应、加载和错误状态，以及重新获取入口。
 */
export function useAdminCollection<T>(load: () => Promise<PageResult<T>>) {
  const [state, setState] = useState<CollectionState<T>>({ loading: true, error: "" });
  const [revision, refresh] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    let active = true;

    /**
     * 获取当前筛选结果并保留可重试的错误信息。
     * @returns 本次列表请求结束时兑现。
     */
    async function requestPage() {
      await Promise.resolve();
      if (!active) {
        return;
      }
      setState(previous => ({ ...previous, loading: true, error: "" }));
      try {
        const data = await load();
        if (active) {
          setState({ data, loading: false, error: "" });
        }
      } catch (failure) {
        if (active) {
          setState({ loading: false, error: failure instanceof Error ? failure.message : "加载失败，请重试。" });
        }
      }
    }

    void requestPage();
    return () => {
      active = false;
    };
  }, [load, revision]);

  return { ...state, refresh };
}
