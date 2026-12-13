/**
 * 商品管理列表、快捷状态变更和创建草稿。
 */
"use client";

import { ArrowRightOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, App, Button, Empty, Form, Input, Modal, Select, Space, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { adminProductsApi, type Product, type ProductPayload } from "../api";
import { useAdminCollection } from "./AdminCollection";
import { productChatPolicies, productStatuses } from "./AdminProductLabels";
import { money } from "./format";
import { WorkspaceHeader } from "./WorkspaceHeader";

/**
 * 展示可管理的商品，并提供查找、创建、查看和上下架操作。
 * @returns 商品管理列表页。
 */
export default function AdminProductsPage() {
  const { message, modal } = App.useApp();
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<Product["status"]>();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusChangingId, setStatusChangingId] = useState<string>();
  const [form] = Form.useForm<ProductPayload>();
  const load = useCallback(() => adminProductsApi.list({ page, page_size: 20, keyword, status }), [keyword, page, status]);
  const collection = useAdminCollection(load);

  /**
   * 保存初始商品资料，并前往正式编辑页面。
   * @param values 草稿标题和简介。
   * @returns 创建请求完成时兑现。
   */
  async function createProduct(values: ProductPayload) {
    setSaving(true);
    try {
      const product = await adminProductsApi.create({ ...values, chat_policy: "inherit" });
      setOpen(false);
      form.resetFields();
      message.success("商品草稿已创建");
      router.push(`/admin/products/${encodeURIComponent(product.id)}`);
    } catch (failure) {
      message.error(failure instanceof Error ? failure.message : "创建草稿失败");
    } finally {
      setSaving(false);
    }
  }

  /**
   * 执行商品上下架，并从后端重新读取筛选后的页面。
   * @param product 选中的商品。
   * @param nextStatus 已上架或已下架。
   * @returns 状态操作完成时兑现。
   */
  async function changeProductStatus(product: Product, nextStatus: "published" | "offline") {
    setStatusChangingId(product.id);
    try {
      if (nextStatus === "published") {
        await adminProductsApi.publish(product.id);
      } else {
        await adminProductsApi.offline(product.id);
      }
      collection.refresh();
      message.success(nextStatus === "published" ? "商品已上架" : "商品已下架");
    } catch (failure) {
      message.error(failure instanceof Error ? failure.message : "商品状态更新失败");
    } finally {
      setStatusChangingId(undefined);
    }
  }

  const columns: ColumnsType<Product> = [
    {
      title: "商品",
      dataIndex: "title",
      width: 230,
      render: (title: string, product) => (
        <>
          <Link
            className="admin-row-title"
            href={`/admin/products/${encodeURIComponent(product.id)}`}>
            {title}
          </Link>
          {product.summary && <span className="admin-row-meta">{product.summary}</span>}
        </>
      )
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 92,
      render: (value: Product["status"]) => <Tag color={productStatuses[value].color}>{productStatuses[value].label}</Tag>
    },
    { title: "价格", dataIndex: "price", width: 110, render: value => money(value) || "—" },
    { title: "咨询", dataIndex: "chat_policy", width: 120, render: (value: Product["chat_policy"]) => productChatPolicies[value] },
    {
      title: "操作",
      width: 175,
      render: (_, product) => (
        <Space>
          <Link href={`/admin/products/${encodeURIComponent(product.id)}`}>
            编辑 <ArrowRightOutlined aria-hidden="true" />
          </Link>
          <Button
            type="text"
            loading={statusChangingId === product.id}
            disabled={Boolean(statusChangingId)}
            onClick={() => {
              if (product.status === "published") {
                modal.confirm({
                  title: `下架「${product.title}」？`,
                  content: "下架后，访客无法继续查看商品。",
                  okText: "下架",
                  cancelText: "取消",
                  onOk: () => changeProductStatus(product, "offline")
                });
              } else {
                void changeProductStatus(product, "published");
              }
            }}>
            {product.status === "published" ? "下架" : "上架"}
          </Button>
        </Space>
      )
    }
  ];

  return (
    <main className="workspace">
      <WorkspaceHeader
        title="商品管理"
        description="维护商品资料、展厅上下架与咨询策略。"
        action={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setOpen(true)}>
            新建商品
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
        aria-label="商品列表">
        <div className="admin-filter-bar">
          <Input.Search
            aria-label="搜索商品"
            placeholder="按商品名称搜索"
            allowClear
            onSearch={value => {
              setKeyword(value.trim());
              setPage(1);
            }}
          />
          <Select
            aria-label="商品状态"
            placeholder="全部状态"
            value={status}
            allowClear
            options={Object.entries(productStatuses)
              .filter(([value]) => value !== "deleted")
              .map(([value, state]) => ({ value, label: state.label }))}
            onChange={value => {
              setStatus(value);
              setPage(1);
            }}
          />
          <Button
            icon={<ReloadOutlined />}
            onClick={collection.refresh}
            loading={collection.loading}>
            刷新
          </Button>
        </div>
        <Table
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={collection.data?.items ?? []}
          loading={collection.loading}
          scroll={{ x: 720 }}
          pagination={{ current: page, pageSize: 20, total: collection.data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={keyword || status ? "暂无符合条件的商品" : "暂无商品"}
              />
            )
          }}
        />
      </section>

      <Modal
        title="新建商品草稿"
        open={open}
        confirmLoading={saving}
        onCancel={() => {
          if (!saving) setOpen(false);
        }}
        onOk={() => form.submit()}
        okText="创建并编辑"
        cancelText="取消">
        <Form
          form={form}
          layout="vertical"
          onFinish={createProduct}>
          <Form.Item
            name="title"
            label="商品名称"
            rules={[{ required: true, whitespace: true, message: "请输入商品名称" }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="summary"
            label="简介"
            rules={[{ required: true, whitespace: true, message: "请输入商品简介" }]}>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </main>
  );
}
