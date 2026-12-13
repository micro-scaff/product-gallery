/**
 * 管理后台系统咨询开关。
 */
"use client";

import { ReloadOutlined, SaveOutlined } from "@ant-design/icons";
import { Alert, App, Button, Radio, Skeleton } from "antd";
import { useCallback, useEffect, useState } from "react";
import { settingsApi, type ChatSetting } from "../api";
import { WorkspaceHeader } from "./WorkspaceHeader";

/**
 * 读取全局咨询开关，并在用户保存时提交更改。
 * @returns 系统设置页。
 */
export default function AdminSettingsPage() {
  const { message } = App.useApp();
  const [value, setValue] = useState<ChatSetting["value"]>();
  const [savedValue, setSavedValue] = useState<ChatSetting["value"]>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const setting = await settingsApi.getChatSetting();
      setValue(setting.value);
      setSavedValue(setting.value);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "读取设置失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  /**
   * 保存全局咨询配置。
   * @returns 设置更新请求完成时兑现。
   */
  async function save() {
    if (!value) {
      return;
    }
    setSaving(true);
    try {
      const setting = await settingsApi.updateChatSetting(value);
      setSavedValue(setting.value);
      setValue(setting.value);
      message.success("咨询设置已保存");
    } catch (failure) {
      message.error(failure instanceof Error ? failure.message : "保存设置失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="workspace">
      <WorkspaceHeader
        title="系统设置"
        action={
          <>
            <Button
              icon={<ReloadOutlined />}
              loading={loading}
              disabled={saving}
              onClick={load}>
              重新读取
            </Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={saving}
              disabled={loading || !value || value === savedValue}
              onClick={save}>
              保存设置
            </Button>
          </>
        }
      />
      {error && (
        <Alert
          className="admin-inline-alert"
          title={error}
          type="error"
          showIcon
        />
      )}
      <section
        className="admin-panel"
        aria-labelledby="setting-chat">
        <h2
          className="admin-panel-heading"
          id="setting-chat">
          全局咨询
        </h2>
        <div className="admin-panel-body admin-settings-body">
          <p>关闭后，展厅商品隐藏咨询入口，已有会话只读。开启后，各商品可以独立关闭咨询。</p>
          {loading ? (
            <Skeleton
              active
              title={false}
              paragraph={{ rows: 1 }}
            />
          ) : (
            value && (
              <Radio.Group
                aria-labelledby="setting-chat"
                value={value}
                disabled={saving}
                onChange={event => setValue(event.target.value)}
                options={[
                  { label: "启用咨询", value: "enabled" },
                  { label: "关闭咨询", value: "disabled" }
                ]}
              />
            )
          )}
        </div>
      </section>
    </main>
  );
}
