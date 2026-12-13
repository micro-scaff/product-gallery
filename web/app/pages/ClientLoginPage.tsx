"use client";

/** 展厅手机号登录表单和按需刷新的图形验证码。 */
import { ArrowLeftOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Button, Form, Image, Input } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clientAuthApi } from "../api/clientAuth";
import type { Captcha } from "../api/types";
import { GalleryNavigation } from "../components/GalleryNavigation";
import { getVisitorDeviceId, saveClientSession } from "../request/client-session";
import { clientPhonePattern } from "./client-account";
import styles from "./client-account.module.css";

type LoginFields = { phone: string; password: string; captcha: string };
type CaptchaState = { phone: string; revision: number; data?: Captcha; error?: string };
/**
 * 在手机号有效时加载验证码，并提交设备关联和登录凭据。
 * @param props 登录成功后的站内返回路径。
 * @returns 展厅用户登录页面。
 */
export default function ClientLoginPage({ returnTo }: { returnTo: string }) {
  const router = useRouter();
  const [form] = Form.useForm<LoginFields>();
  const watchedPhone = Form.useWatch("phone", form)?.trim() ?? "";
  const phoneValid = clientPhonePattern.test(watchedPhone);
  const [revision, setRevision] = useState(0);
  const [captcha, setCaptcha] = useState<CaptchaState>();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const currentCaptcha = captcha?.phone === watchedPhone && captcha.revision === revision ? captcha : undefined;

  useEffect(() => {
    if (!phoneValid) return;
    const pending = new AbortController();
    void clientAuthApi
      .captcha(pending.signal)
      .then(data => {
        if (!pending.signal.aborted) setCaptcha({ phone: watchedPhone, revision, data });
      })
      .catch(() => {
        if (!pending.signal.aborted) setCaptcha({ phone: watchedPhone, revision, error: "验证码加载失败，请刷新后重试。" });
      });
    return () => pending.abort();
  }, [phoneValid, revision, watchedPhone]);

  /**
   * 清空已经输入的答案并请求新的验证码。
   * @returns 无返回值。
   */
  function refreshCaptcha() {
    form.resetFields(["captcha"]);
    setRevision(value => value + 1);
  }

  /**
   * 校验验证码并保存服务端签发的会话。
   * @param values 登录表单提交字段。
   * @returns 登录请求处理完成时兑现。
   */
  async function login(values: LoginFields) {
    if (!currentCaptcha?.data || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await clientAuthApi.login({
        phone: values.phone.trim(),
        password: values.password,
        captcha_id: currentCaptcha.data.captcha_id,
        captcha_value: values.captcha.trim(),
        device_fingerprint: await getVisitorDeviceId()
      });
      saveClientSession(result.session);
      router.replace(returnTo);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "登录失败，请重试。");
      refreshCaptcha();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.page}>
      <GalleryNavigation />
      <main
        className={styles.login}
        id="main-content"
        tabIndex={-1}>
        <div className={styles.intro}>
          <span className={styles.brandMark}>Product Gallery</span>
          <h1>登录展厅账户</h1>
          <p>登录后可继续已有的商品咨询，也可以更新自己的账户资料。</p>
          <Link
            className={styles.back}
            href="/products">
            <ArrowLeftOutlined aria-hidden="true" /> 返回商品展厅
          </Link>
        </div>
        <section
          className={styles.panel}
          aria-label="手机号登录">
          <h2>手机号登录</h2>
          <Form<LoginFields>
            form={form}
            layout="vertical"
            size="large"
            onFinish={login}>
            {error && (
              <Alert
                className={styles.feedback}
                showIcon
                type="error"
                title={error}
              />
            )}
            <Form.Item
              name="phone"
              label="手机号"
              validateTrigger="onBlur"
              rules={[
                { required: true, message: "请输入手机号。" },
                { pattern: clientPhonePattern, transform: (value: string) => value?.trim(), message: "请输入 11 位有效手机号。" }
              ]}>
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="username"
                maxLength={11}
                onChange={() => form.resetFields(["captcha"])}
              />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: "请输入密码。" }]}>
              <Input.Password autoComplete="current-password" />
            </Form.Item>
            {phoneValid && (
              <>
                <Form.Item
                  name="captcha"
                  label="图形验证码"
                  rules={[{ required: true, whitespace: true, message: "请输入图片中的验证码。" }]}>
                  <Input autoComplete="off" />
                </Form.Item>
                <div className={styles.captcha}>
                  {currentCaptcha?.data && (
                    <Image
                      preview={false}
                      src={currentCaptcha.data.captcha_image}
                      alt="图形验证码"
                    />
                  )}
                  {!currentCaptcha && <span role="status">正在加载验证码</span>}
                  <Button
                    type="text"
                    icon={<ReloadOutlined />}
                    onClick={refreshCaptcha}
                    disabled={submitting}>
                    刷新验证码
                  </Button>
                </div>
                {currentCaptcha?.error && (
                  <Alert
                    className={styles.feedback}
                    type="error"
                    title={currentCaptcha.error}
                  />
                )}
              </>
            )}
            <Button
              block
              type="primary"
              htmlType="submit"
              loading={submitting}
              disabled={!currentCaptcha?.data}>
              登录
            </Button>
          </Form>
        </section>
      </main>
    </div>
  );
}
