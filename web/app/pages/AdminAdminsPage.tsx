/**
 * 超级管理员的普通管理员维护列表和账号表单。
 */
"use client";

import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, App, Button, Empty, Form, Input, Modal, Space, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useCallback, useState } from "react";
import { adminsApi, type Admin } from "../api";
import { useAdminCollection } from "./AdminCollection";
import { WorkspaceHeader } from "./WorkspaceHeader";

type AccountAction = { kind: "create" } | { kind: "edit" | "password"; admin: Admin };
type AccountForm = { username: string; password: string };

/**
 * 展示管理员和状态，并提供普通管理员的维护操作。
 * @returns 管理员工作区。
 */
export default function AdminAdminsPage() {
  const { message, modal } = App.useApp();
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<AccountAction>();
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<AccountForm>();
  const load = useCallback(() => adminsApi.list({ page, page_size: 20 }), [page]);
  const collection = useAdminCollection(load);

  /**
   * 打开账号操作表单，避免保留上一次输入。
   * @param action 创建、编辑或重置密码的上下文。
   * @returns 无返回值。
   */
  function openDialog(action: AccountAction) {
    form.resetFields();
    if (action.kind === "edit") {
      form.setFieldValue("username", action.admin.username);
    }
    setDialog(action);
  }

  /**
   * 提交当前账号操作。
   * @param values 所选操作所需的表单字段。
   * @returns 业务请求完成时兑现。
   */
  async function submit(values: AccountForm) {
    if (!dialog) {
      return;
    }
    setSaving(true);
    try {
      switch (dialog.kind) {
        case "edit":
          await adminsApi.update(dialog.admin.id, { username: values.username.trim() });
          break;
        case "password":
          await adminsApi.resetPassword(dialog.admin.id, values.password);
          break;
        case "create":
          await adminsApi.create({ username: values.username.trim(), password: values.password });
          setPage(1);
          break;
      }
      setDialog(undefined);
      form.resetFields();
      collection.refresh();
      message.success(dialog.kind === "password" ? "密码已重置" : "管理员资料已保存");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "管理员操作失败");
    } finally {
      setSaving(false);
    }
  }

  /**
   * 按确认操作变更普通管理员的状态。
   * @param admin 当前选中的普通管理员。
   * @returns 状态请求完成时兑现。
   */
  async function toggleStatus(admin: Admin) {
    const status = admin.status === "active" ? "disabled" : "active";
    try {
      await adminsApi.update(admin.id, { status });
      collection.refresh();
      message.success(status === "active" ? "管理员已启用" : "管理员已禁用");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "管理员状态更新失败");
    }
  }

  const columns: ColumnsType<Admin> = [
    {
      title: "管理员",
      dataIndex: "username",
      width: 185,
      render: (username, admin) => (
        <>
          <span className="admin-row-title">{username}</span>
          <span className="admin-row-meta">{admin.id}</span>
        </>
      )
    },
    { title: "角色", dataIndex: "role", width: 115, render: (role: Admin["role"]) => (role === "super_admin" ? "超级管理员" : "普通管理员") },
    { title: "状态", dataIndex: "status", width: 95, render: (status: Admin["status"]) => <Tag color={status === "active" ? "success" : "default"}>{status === "active" ? "已启用" : "已禁用"}</Tag> },
    {
      title: "操作",
      width: 270,
      render: (_, admin) =>
        admin.role === "super_admin" ? (
          "—"
        ) : (
          <Space size={4}>
            <Button
              type="text"
              onClick={() => openDialog({ kind: "edit", admin })}>
              编辑
            </Button>
            <Button
              type="text"
              onClick={() => openDialog({ kind: "password", admin })}>
              重置密码
            </Button>
            <Button
              type="text"
              danger={admin.status === "active"}
              onClick={() => {
                if (admin.status === "disabled") {
                  void toggleStatus(admin);
                  return;
                }
                modal.confirm({
                  title: `禁用「${admin.username}」？`,
                  content: "该管理员将无法继续使用管理后台。请先处理其商品和未结束的会话。",
                  okText: "禁用",
                  okButtonProps: { danger: true },
                  cancelText: "取消",
                  onOk: () => toggleStatus(admin)
                });
              }}>
              {admin.status === "active" ? "禁用" : "启用"}
            </Button>
          </Space>
        )
    }
  ];

  return (
    <main className="workspace">
      <WorkspaceHeader
        title="管理员"
        description="管理普通管理员的账号、权限状态和密码。"
        action={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => openDialog({ kind: "create" })}>
            新建管理员
          </Button>
        }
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
        aria-label="管理员列表">
        <div className="admin-filter-bar">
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
          scroll={{ x: 665 }}
          pagination={{ current: page, pageSize: 20, total: collection.data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="暂无管理员"
              />
            )
          }}
        />
      </section>
      <Modal
        title={dialog?.kind === "edit" ? "编辑管理员" : dialog?.kind === "password" ? "重置管理员密码" : "新建管理员"}
        open={Boolean(dialog)}
        confirmLoading={saving}
        onCancel={() => {
          if (!saving) setDialog(undefined);
        }}
        onOk={() => form.submit()}
        okText="确认"
        cancelText="取消"
        forceRender>
        <Form
          form={form}
          layout="vertical"
          onFinish={submit}>
          {dialog?.kind !== "password" && (
            <Form.Item
              name="username"
              label="账号"
              rules={[{ required: true, whitespace: true, message: "请输入账号" }]}
              preserve={false}>
              <Input autoComplete="off" />
            </Form.Item>
          )}
          {dialog?.kind !== "edit" && (
            <Form.Item
              name="password"
              label="新密码"
              rules={[{ required: true, message: "请输入密码" }]}
              preserve={false}>
              <Input.Password autoComplete="new-password" />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </main>
  );
}
