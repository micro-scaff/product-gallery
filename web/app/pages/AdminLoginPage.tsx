/**
 * 管理员登录表单和已有会话核验。
 */
"use client";

import { ArrowLeftOutlined, AppstoreOutlined, LoginOutlined } from "@ant-design/icons";
import { Alert, Button, Form, Input } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authApi } from "../api";
import { RequestError } from "../request";
import { clearStoredAdminAuth, getStoredAdminAuth, saveStoredAdminAuth } from "../request/session";
import "../components/admin-workspace.css";

type LoginForm = { username: string; password: string };

/**
 * 渲染管理登录入口并在验证后进入商品管理。
 * @returns 登录页面。
 */
export default function AdminLoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getStoredAdminAuth()) {
      void authApi
        .adminMe()
        .then(() => router.replace("/admin/products"))
        .catch((failure: unknown) => {
          if (failure instanceof RequestError && failure.status === 401) {
            clearStoredAdminAuth();
          }
        });
    }
  }, [router]);

  /**
   * 保存成功核验的管理会话，再前往商品管理。
   * @param values 用户提交的管理账号与密码。
   * @returns 登录尝试结束时兑现。
   */
  async function login(values: LoginForm) {
    setLoading(true);
    setError("");
    try {
      const auth = await authApi.adminLogin({ ...values, username: values.username.trim() });
      saveStoredAdminAuth(auth);
      router.replace("/admin/products");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "登录失败，请重试。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page admin-sign-in">
      <Link
        className="admin-footer-link admin-login-back"
        href="/products">
        <ArrowLeftOutlined aria-hidden="true" /> 返回展厅
      </Link>
      <section className="login-panel">
        <span
          className="admin-sidebar-mark"
          aria-hidden="true">
          <AppstoreOutlined />
        </span>
        <h1>登录管理后台</h1>
        <Form<LoginForm>
          layout="vertical"
          onFinish={login}>
          {error && (
            <Alert
              className="admin-login-error"
              type="error"
              showIcon
              title={error}
            />
          )}
          <Form.Item
            name="username"
            label="账号"
            rules={[{ required: true, whitespace: true, message: "请输入管理员账号" }]}>
            <Input
              placeholder="输入管理员账号"
              autoComplete="username"
            />
          </Form.Item>
          <Form.Item
            name="password"
            label="密码"
            rules={[{ required: true, message: "请输入密码" }]}>
            <Input.Password
              placeholder="输入密码"
              autoComplete="current-password"
            />
          </Form.Item>
          <Button
            block
            type="primary"
            htmlType="submit"
            icon={<LoginOutlined />}
            loading={loading}>
            登录
          </Button>
        </Form>
      </section>
    </main>
  );
}
