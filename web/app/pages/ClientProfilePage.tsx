"use client";

/** 个人中心，负责账户资料、头像、修改密码及退出操作。 */
import { LogoutOutlined, UploadOutlined, UserOutlined } from "@ant-design/icons";
import { Alert, App, Avatar, Button, Form, Input, Skeleton, Tag } from "antd";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { clientAuthApi } from "../api/clientAuth";
import type { User } from "../api/types";
import { GalleryNavigation } from "../components/GalleryNavigation";
import { publicAssetUrl, RequestError } from "../request";
import { clearClientSession, getStoredClientSession } from "../request/client-session";
import { clientPhonePattern } from "./client-account";
import styles from "./client-account.module.css";

type ProfileFields = { phone: string };
type PasswordFields = { current_password: string; new_password: string; confirm: string };
type PageState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; user: User };
const avatarTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const avatarLimit = 5 * 1024 * 1024;

/**
 * 渲染当前用户的资料和两组独立的保存操作。
 * @returns 个人中心页面。
 */
export default function ClientProfilePage() {
  const router = useRouter();
  const { message } = App.useApp();
  const [profileForm] = Form.useForm<ProfileFields>();
  const [passwordForm] = Form.useForm<PasswordFields>();
  const avatarInput = useRef<HTMLInputElement>(null);
  const avatarDraft = useRef<{ file: File; url: string }>(null);
  const [state, setState] = useState<PageState>({ status: "loading" });
  const [revision, setRevision] = useState(0);
  const [file, setFile] = useState<File>();
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    if (!getStoredClientSession()) {
      router.replace("/login?next=/profile");
      return;
    }
    const pending = new AbortController();
    void clientAuthApi
      .profile(pending.signal)
      .then(user => {
        if (pending.signal.aborted) return;
        profileForm.setFieldsValue({ phone: user.phone });
        setState({ status: "ready", user });
      })
      .catch((failure: unknown) => {
        if (pending.signal.aborted) return;
        if (failure instanceof RequestError && failure.status === 401) {
          router.replace("/login?next=/profile");
          return;
        }
        setState({ status: "error", message: failure instanceof Error ? failure.message : "资料加载失败。" });
      });
    return () => pending.abort();
  }, [profileForm, revision, router]);

  /**
   * 拒绝不支持的头像类型或大小，保存待提交的文件。
   * @param selected 用户选中的本地文件。
   * @returns 无返回值。
   */
  function selectAvatar(selected?: File) {
    if (!selected) return;
    if (!avatarTypes.includes(selected.type) || selected.size > avatarLimit || selected.size === 0) {
      setProfileError("请选择大小不超过 5 MB 的 JPG、PNG、WebP 或 GIF 图片。");
      return;
    }
    setProfileError("");
    setFile(selected);
    avatarDraft.current = null;
  }

  /**
   * 先上传新头像，再与手机号一同保存。提交失败时可复用已上传头像。
   * @param values 当前资料表单字段。
   * @returns 资料保存结束时兑现。
   */
  async function saveProfile(values: ProfileFields) {
    if (state.status !== "ready" || saving || changing || leaving) return;
    setSaving(true);
    setProfileError("");
    try {
      if (file && avatarDraft.current?.file !== file) {
        avatarDraft.current = { file, url: await clientAuthApi.uploadAvatar(file) };
      }
      const avatar = avatarDraft.current?.url ?? state.user.avatar_url ?? "";
      const user = await clientAuthApi.updateProfile({ phone: values.phone.trim(), avatar_url: avatar });
      setState({ status: "ready", user });
      profileForm.setFieldsValue({ phone: user.phone });
      avatarDraft.current = null;
      setFile(undefined);
      void message.success("个人资料已保存。");
    } catch (failure) {
      if (failure instanceof RequestError && failure.status === 401) router.replace("/login?next=/profile");
      setProfileError(failure instanceof Error ? failure.message : "保存失败，请重试。");
    } finally {
      setSaving(false);
    }
  }

  /**
   * 提交由当前密码核验保护的密码修改请求。
   * @param values 密码表单字段，确认值仅参与前端验证。
   * @returns 密码修改结束时兑现。
   */
  async function savePassword(values: PasswordFields) {
    if (saving || changing || leaving) return;
    setChanging(true);
    setPasswordError("");
    try {
      await clientAuthApi.changePassword({ current_password: values.current_password, new_password: values.new_password });
      passwordForm.resetFields();
      void message.success("密码已更新。");
    } catch (failure) {
      if (failure instanceof RequestError && failure.status === 401) router.replace("/login?next=/profile");
      setPasswordError(failure instanceof Error ? failure.message : "密码更新失败，请重试。");
    } finally {
      setChanging(false);
    }
  }

  /**
   * 退出当前账户并返回商品展厅。
   * @returns 请求结束且浏览器会话已清理时兑现。
   */
  async function logout() {
    setLeaving(true);
    try {
      await clientAuthApi.logout();
    } catch {
      void message.warning("本机已退出，服务端会话暂未确认结束。");
    } finally {
      clearClientSession();
      router.replace("/products");
    }
  }

  return (
    <div className={styles.page}>
      <GalleryNavigation />
      <main
        className={styles.profile}
        id="main-content"
        tabIndex={-1}>
        <div className={styles.profileHeader}>
          <h1>个人中心</h1>
          {state.status === "ready" && (
            <Button
              size="large"
              icon={<LogoutOutlined />}
              loading={leaving}
              disabled={saving || changing}
              onClick={logout}>
              退出登录
            </Button>
          )}
        </div>
        {state.status === "loading" && (
          <section aria-label="正在加载个人资料">
            <Skeleton active />
          </section>
        )}
        {state.status === "error" && (
          <Alert
            showIcon
            type="error"
            title={state.message}
            action={
              <Button
                onClick={() => {
                  setState({ status: "loading" });
                  setRevision(value => value + 1);
                }}>
                重试
              </Button>
            }
          />
        )}
        <div
          className={styles.profileSections}
          hidden={state.status !== "ready"}>
          <section className={styles.section}>
            <h2>账户资料</h2>
            <div className={styles.avatar}>
              <Avatar
                size={64}
                src={state.status === "ready" ? publicAssetUrl(state.user.avatar_url) : undefined}
                icon={<UserOutlined aria-hidden="true" />}
              />
              <div className={styles.avatarInfo}>
                <input
                  ref={avatarInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  hidden
                  onChange={event => {
                    selectAvatar(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <Button
                  icon={<UploadOutlined />}
                  disabled={saving || changing || leaving}
                  onClick={() => avatarInput.current?.click()}>
                  选择头像
                </Button>
                <small>{file?.name ?? "JPG、PNG、WebP 或 GIF，最大 5 MB"}</small>
              </div>
            </div>
            {state.status === "ready" && (
              <p>
                账号状态 <Tag color={state.user.status === "active" ? "green" : "red"}>{state.user.status === "active" ? "正常" : "已禁用"}</Tag>
              </p>
            )}
            {profileError && (
              <Alert
                className={styles.feedback}
                type="error"
                showIcon
                title={profileError}
              />
            )}
            <Form<ProfileFields>
              form={profileForm}
              layout="vertical"
              size="large"
              onFinish={saveProfile}>
              <Form.Item
                label="手机号"
                name="phone"
                rules={[
                  { required: true, message: "请输入手机号。" },
                  { pattern: clientPhonePattern, message: "请输入 11 位有效手机号。" }
                ]}>
                <Input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={11}
                />
              </Form.Item>
              <Button
                htmlType="submit"
                type="primary"
                loading={saving}
                disabled={changing || leaving}>
                保存资料
              </Button>
            </Form>
          </section>
          <section className={styles.section}>
            <h2>修改密码</h2>
            <p>更新密码后，其他设备需要重新登录。</p>
            {passwordError && (
              <Alert
                className={styles.feedback}
                type="error"
                showIcon
                title={passwordError}
              />
            )}
            <Form<PasswordFields>
              form={passwordForm}
              layout="vertical"
              size="large"
              onFinish={savePassword}>
              <Form.Item
                label="当前密码"
                name="current_password"
                rules={[{ required: true, message: "请输入当前密码。" }]}>
                <Input.Password autoComplete="current-password" />
              </Form.Item>
              <Form.Item
                label="新密码"
                name="new_password"
                rules={[{ required: true, message: "请输入新密码。" }]}>
                <Input.Password autoComplete="new-password" />
              </Form.Item>
              <Form.Item
                label="确认新密码"
                name="confirm"
                dependencies={["new_password"]}
                rules={[
                  { required: true, message: "请再次输入新密码。" },
                  ({ getFieldValue }) => ({
                    validator: (_, value: string) => (!value || value === getFieldValue("new_password") ? Promise.resolve() : Promise.reject(new Error("两次输入的密码不一致。")))
                  })
                ]}>
                <Input.Password autoComplete="new-password" />
              </Form.Item>
              <Button
                htmlType="submit"
                type="primary"
                loading={changing}
                disabled={saving || leaving}>
                更新密码
              </Button>
            </Form>
          </section>
        </div>
      </main>
    </div>
  );
}
