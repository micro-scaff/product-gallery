/**
 * 管理台用户查询、详情和账号状态维护。
 */
"use client";

import { ReloadOutlined } from "@ant-design/icons";
import { Alert, App, Button, Descriptions, Empty, Form, Input, Modal, Select, Space, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useState } from "react";
import { type User, usersApi } from "../api";
import type { AdminUserDetail } from "../api/users";
import { getStoredAdminRole } from "../request/session";
import { useAdminCollection } from "./AdminCollection";
import { WorkspaceHeader } from "./WorkspaceHeader";

/**
 * 展示分页用户，支持查询、资料查看和账号维护。
 * @returns 用户管理页。
 */
export default function AdminUsersPage() {
  const { message, modal } = App.useApp();
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<User["status"]>();
  const [detail, setDetail] = useState<AdminUserDetail>();
  const [detailLoading, setDetailLoading] = useState<string>();
  const [passwordTarget, setPasswordTarget] = useState<User>();
  const [savingPassword, setSavingPassword] = useState(false);
  const [form] = Form.useForm<{ password: string }>();
  const showWholePhone = getStoredAdminRole() === "super_admin";
  const load = useCallback(() => usersApi.list({ page, page_size: 20, keyword, status }), [keyword, page, status]);
  const collection = useAdminCollection(load);

  /**
   * 读取用户详情并打开当前页面中的资料弹窗。
   * @param user 当前行对应的用户。
   * @returns 资料查询结束时兑现。
   */
  async function showDetail(user: User) {
    setDetailLoading(user.id);
    try {
      setDetail(await usersApi.detail(user.id));
    } catch (error) {
      message.error(error instanceof Error ? error.message : "查询用户资料失败");
    } finally {
      setDetailLoading(undefined);
    }
  }

  /**
   * 更新账号状态，并刷新当前筛选结果。
   * @param user 需要变更状态的用户。
   * @returns 状态变更完成时兑现。
   */
  async function toggleStatus(user: User) {
    try {
      await usersApi.updateStatus(user.id, user.status === "active" ? "disabled" : "active");
      collection.refresh();
      message.success("用户状态已更新");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "用户状态更新失败");
    }
  }

  /**
   * 保存所选用户的新密码。
   * @param values 新密码。
   * @returns 密码重置完成时兑现。
   */
  async function resetPassword(values: { password: string }) {
    if (!passwordTarget) {
      return;
    }
    setSavingPassword(true);
    try {
      await usersApi.resetPassword(passwordTarget.id, values.password);
      setPasswordTarget(undefined);
      form.resetFields();
      message.success("密码已重置");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "密码重置失败");
    } finally {
      setSavingPassword(false);
    }
  }

  const columns: ColumnsType<User> = [
    {
      title: "用户",
      dataIndex: "phone",
      width: 177,
      render: (phone, user) => (
        <>
          <Button
            className="admin-row-title"
            type="link"
            onClick={() => void showDetail(user)}
            loading={detailLoading === user.id}>
            {visiblePhone(phone, showWholePhone)}
          </Button>
          <span className="admin-row-meta">{user.id}</span>
        </>
      )
    },
    { title: "状态", dataIndex: "status", width: 95, render: (value: User["status"]) => <Tag color={value === "active" ? "success" : "default"}>{value === "active" ? "已启用" : "已禁用"}</Tag> },
    { title: "最近登录", dataIndex: "last_login_at", width: 165, render: dateText },
    {
      title: "操作",
      width: 190,
      render: (_, user) => (
        <Space size={4}>
          <Button
            type="text"
            danger={user.status === "active"}
            onClick={() => {
              if (user.status === "disabled") {
                void toggleStatus(user);
              } else {
                modal.confirm({
                  title: "禁用此用户？",
                  content: "禁用后，该用户将无法登录或继续发送咨询消息。",
                  okText: "禁用",
                  okButtonProps: { danger: true },
                  cancelText: "取消",
                  onOk: () => toggleStatus(user)
                });
              }
            }}>
            {user.status === "active" ? "禁用" : "启用"}
          </Button>
          <Button
            type="text"
            onClick={() => {
              form.resetFields();
              setPasswordTarget(user);
            }}>
            重置密码
          </Button>
        </Space>
      )
    }
  ];

  return (
    <main className="workspace">
      <WorkspaceHeader
        title="访客与用户"
        description="查询已注册用户，维护账号状态与密码。"
      />
      {collection.error && (
        <Alert
          className="admin-inline-alert"
          title={collection.error}
          type="error"
          showIcon
        />
      )}
      <section
        className="admin-panel"
        aria-label="用户列表">
        <div className="admin-filter-bar">
          <Input.Search
            aria-label="搜索用户"
            placeholder="搜索用户 ID 或手机号"
            allowClear
            onSearch={value => {
              setKeyword(value.trim());
              setPage(1);
            }}
          />
          <Select
            aria-label="用户状态"
            placeholder="全部状态"
            allowClear
            value={status}
            options={[
              { value: "active", label: "已启用" },
              { value: "disabled", label: "已禁用" }
            ]}
            onChange={value => {
              setStatus(value);
              setPage(1);
            }}
          />
          <Button
            icon={<ReloadOutlined />}
            loading={collection.loading}
            onClick={collection.refresh}>
            刷新
          </Button>
        </div>
        <Table
          columns={columns}
          rowKey="id"
          size="middle"
          dataSource={collection.data?.items ?? []}
          loading={collection.loading}
          scroll={{ x: 627 }}
          pagination={{ current: page, pageSize: 20, total: collection.data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={keyword || status ? "暂无符合条件的用户" : "暂无用户"}
              />
            )
          }}
        />
      </section>
      <Modal
        title="用户资料"
        open={Boolean(detail)}
        onCancel={() => setDetail(undefined)}
        footer={<Button onClick={() => setDetail(undefined)}>关闭</Button>}>
        {detail && (
          <Descriptions
            column={1}
            items={[
              { key: "id", label: "用户 ID", children: detail.id },
              { key: "phone", label: "手机号", children: visiblePhone(detail.phone, showWholePhone) },
              { key: "status", label: "状态", children: detail.status === "active" ? "已启用" : "已禁用" },
              { key: "created", label: "注册时间", children: dateText(detail.created_at) },
              { key: "login", label: "最近登录", children: dateText(detail.last_login_at) }
            ]}
          />
        )}
      </Modal>
      <Modal
        title="重置用户密码"
        open={Boolean(passwordTarget)}
        confirmLoading={savingPassword}
        onCancel={() => {
          if (!savingPassword) setPasswordTarget(undefined);
        }}
        onOk={() => form.submit()}
        okText="重置"
        cancelText="取消"
        forceRender>
        <Form
          form={form}
          layout="vertical"
          onFinish={resetPassword}>
          <Form.Item
            name="password"
            label="新密码"
            rules={[{ required: true, message: "请输入新密码" }]}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </main>
  );
}

/**
 * 按当前角色展示手机号，后端已脱敏的值保持原样。
 * @param phone 用户手机号或后端掩码。
 * @param full 是否具有查看完整号码的权限。
 * @returns 允许在页面显示的号码。
 */
function visiblePhone(phone: string, full: boolean) {
  if (full || phone.includes("*")) {
    return phone;
  }
  return phone.length >= 7 ? phone.slice(0, 3) + "****" + phone.slice(-4) : "已隐藏";
}

/**
 * 将接口时间转为中文本地日期和时间。
 * @param value 可选 ISO 日期时间。
 * @returns 日期时间或占位符。
 */
function dateText(value?: string) {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" : date.toLocaleString("zh-CN", { hour12: false });
}
