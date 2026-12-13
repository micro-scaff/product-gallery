/**
 * 管理端商品资料、Markdown 文档和咨询策略编辑。
 */
"use client";

import { ArrowLeftOutlined, DeleteOutlined, FileTextOutlined, PictureOutlined, SaveOutlined } from "@ant-design/icons";
import { Alert, App, Button, Form, Input, InputNumber, Result, Select, Skeleton, Space, Tag, Upload } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminProductsApi, adminsApi, type Admin, type Product, type ProductPayload } from "../api";
import { MarkdownEditorField, MarkdownPreviewBox } from "../components/MarkdownEditorField";
import { RequestError } from "../request";
import { getStoredAdminRole } from "../request/session";
import { productChatPolicies, productStatuses } from "./AdminProductLabels";
import { WorkspaceHeader } from "./WorkspaceHeader";

const coverTypes = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

/**
 * 为当前管理员加载并编辑指定商品。
 * @param props 商品 ID。
 * @returns 受保护的商品编辑页面。
 */
export default function AdminProductDetailPage({ productId }: { productId: string }) {
  const { message, modal } = App.useApp();
  const router = useRouter();
  const [form] = Form.useForm<ProductPayload>();
  const [product, setProduct] = useState<Product>();
  const [failure, setFailure] = useState<{ message: string; notFound: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState<"cover" | "document">();
  const [assigning, setAssigning] = useState(false);
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [ownerValue, setOwnerValue] = useState<string>();
  const [ownerError, setOwnerError] = useState("");
  const isSuper = getStoredAdminRole() === "super_admin";
  const markdown = Form.useWatch("detail_md", form);

  useEffect(() => {
    let current = true;
    void adminProductsApi
      .detail(productId)
      .then(item => {
        if (current) {
          setProduct(item);
          setOwnerValue(item.owner_admin_id || undefined);
          form.setFieldsValue(productToFormValues(item));
        }
      })
      .catch((error: unknown) => {
        if (current) {
          setFailure({
            message: error instanceof Error ? error.message : "无法读取商品。",
            notFound: error instanceof RequestError && error.status === 404
          });
        }
      });
    return () => {
      current = false;
    };
  }, [attempt, form, productId]);

  useEffect(() => {
    if (!isSuper) {
      return;
    }
    let current = true;
    void adminsApi
      .listActive()
      .then(items => {
        if (current) {
          setAdmins(items.filter(item => item.role === "admin"));
        }
      })
      .catch((error: unknown) => {
        if (current) {
          setOwnerError(error instanceof Error ? error.message : "无法加载可选负责人。");
        }
      });
    return () => {
      current = false;
    };
  }, [isSuper]);

  /**
   * 提交管理表单，经业务校验后更新商品。
   * @param values 当前商品资料与咨询策略。
   * @returns 保存请求结束时兑现。
   */
  async function save(values: ProductPayload) {
    setSaving(true);
    try {
      const saved = await adminProductsApi.update(productId, values);
      setProduct(saved);
      form.setFieldsValue(productToFormValues(saved));
      message.success("商品资料已保存");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  /**
   * 对已经保存的商品资料应用可见性状态。
   * @param publish 是否允许展厅访问商品。
   * @returns 状态变更完成时兑现。
   */
  async function changeStatus(publish: boolean) {
    if (!product) {
      return;
    }
    const savedValues = productToFormValues(product);
    const formValues = form.getFieldsValue();
    if (
      publish &&
      Object.keys(savedValues).some(field => {
        const key = field as keyof ProductPayload;
        return (formValues[key] ?? "") !== (savedValues[key] ?? "");
      })
    ) {
      message.info("请先保存商品资料，再上架。");
      return;
    }
    setStatusBusy(true);
    try {
      if (publish) {
        await adminProductsApi.publish(productId);
      } else {
        await adminProductsApi.offline(productId);
      }
      setProduct({ ...product, status: publish ? "published" : "offline" });
      message.success(publish ? "商品已上架" : "商品已下架");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "状态更新失败");
    } finally {
      setStatusBusy(false);
    }
  }

  /**
   * 保存选中的商品负责人，现有会话仍由各自接待人处理。
   * @returns 分配请求完成时兑现。
   */
  async function assignOwner() {
    if (!ownerValue || !product) {
      return;
    }
    setAssigning(true);
    try {
      await adminProductsApi.assignOwner(productId, ownerValue);
      setProduct({ ...product, owner_admin_id: ownerValue });
      message.success("商品负责人已更新");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "负责人更新失败");
    } finally {
      setAssigning(false);
    }
  }

  /**
   * 上传受支持的封面图，并将返回地址填入待保存的表单。
   * @param file 用户选择的封面文件。
   * @returns 上传完成时兑现。
   */
  async function uploadCover(file: File) {
    if (!coverTypes.has(file.type) || file.size > 5 * 1024 * 1024) {
      message.error("请选择不超过 5 MB 的 JPG、PNG、GIF 或 WebP 图片。");
      return;
    }
    setUploadBusy("cover");
    try {
      const { url } = await adminProductsApi.uploadCover(file);
      form.setFieldValue("cover_url", url);
      message.success("封面已上传，请保存商品资料。");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "封面上传失败");
    } finally {
      setUploadBusy(undefined);
    }
  }

  /**
   * 转换文件，只有转换成功后才替换当前编辑框中的内容。
   * @param file 用户选择的 PDF 或 DOCX 文档。
   * @returns 转换请求完成时兑现。
   */
  async function importDocument(file: File) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".doc")) {
      message.warning("请先将旧版 Word 文档转为 DOCX，再上传。");
      return;
    }
    if (!(name.endsWith(".docx") || name.endsWith(".pdf")) || file.size > 20 * 1024 * 1024) {
      message.error("请选择不超过 20 MB 的 PDF 或 DOCX 文件。");
      return;
    }
    setUploadBusy("document");
    try {
      const { markdown: converted } = await adminProductsApi.convertDocument(productId, file);
      form.setFieldValue("detail_md", converted);
      message.success("已回填 Markdown，请检查后保存。");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "文档转换失败");
    } finally {
      setUploadBusy(undefined);
    }
  }

  if (failure) {
    return (
      <main className="workspace">
        <Result
          status={failure.notFound ? "404" : "error"}
          title={failure.notFound ? "商品不存在" : "无法读取商品"}
          subTitle={failure.message}
          extra={
            <Space>
              <Button href="/admin/products">返回列表</Button>
              {!failure.notFound && (
                <Button
                  type="primary"
                  onClick={() => {
                    setFailure(undefined);
                    setAttempt(value => value + 1);
                  }}>
                  重试
                </Button>
              )}
            </Space>
          }
        />
      </main>
    );
  }

  if (!product) {
    return (
      <main
        className="workspace"
        aria-label="正在加载商品"
        aria-busy="true">
        <Skeleton active />
      </main>
    );
  }

  const status = productStatuses[product.status];
  const busy = saving || statusBusy || Boolean(uploadBusy);

  return (
    <main className="workspace product-admin-detail">
      <Link
        href="/admin/products"
        className="back-link">
        <ArrowLeftOutlined aria-hidden="true" /> 商品管理
      </Link>
      <WorkspaceHeader
        title={product.title}
        action={
          <>
            <Tag color={status.color}>{status.label}</Tag>
            <Button
              loading={statusBusy}
              disabled={busy}
              onClick={() => {
                const publish = product.status !== "published";
                if (!publish) {
                  modal.confirm({
                    title: "下架此商品？",
                    content: "访客将无法继续查看该商品。",
                    okText: "下架",
                    cancelText: "取消",
                    onOk: () => changeStatus(false)
                  });
                } else {
                  void changeStatus(true);
                }
              }}>
              {product.status === "published" ? "下架" : "上架"}
            </Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={saving}
              disabled={busy}
              onClick={() => form.submit()}>
              保存商品
            </Button>
          </>
        }
      />
      <div className="admin-product-grid">
        <section
          className="admin-panel"
          aria-labelledby="product-information">
          <h2
            className="admin-panel-heading"
            id="product-information">
            商品资料
          </h2>
          <div className="admin-panel-body">
            <Form
              form={form}
              layout="vertical"
              onFinish={save}
              initialValues={productToFormValues(product)}>
              <Form.Item
                name="title"
                label="商品名称"
                rules={[{ required: true, whitespace: true }]}>
                <Input />
              </Form.Item>
              <Form.Item
                name="summary"
                label="简介"
                rules={[{ required: true, whitespace: true }]}>
                <Input.TextArea rows={3} />
              </Form.Item>
              <div className="admin-form-inline">
                <Form.Item
                  name="price"
                  label="价格（元）">
                  <InputNumber
                    min={0}
                    precision={2}
                    className="full-width"
                  />
                </Form.Item>
                <Form.Item
                  name="chat_policy"
                  label="咨询策略"
                  extra="系统关闭时，商品咨询一律暂停。">
                  <Select options={Object.entries(productChatPolicies).map(([value, label]) => ({ value, label }))} />
                </Form.Item>
              </div>
              <Form.Item
                name="cover_url"
                label="封面地址">
                <Input />
              </Form.Item>
              <Upload
                accept={Array.from(coverTypes).join(",")}
                showUploadList={false}
                disabled={busy}
                beforeUpload={file => {
                  void uploadCover(file);
                  return Upload.LIST_IGNORE;
                }}>
                <Button
                  icon={<PictureOutlined />}
                  loading={uploadBusy === "cover"}>
                  上传封面
                </Button>
              </Upload>
              <div className="admin-markdown-tools">
                <Upload
                  accept=".pdf,.doc,.docx"
                  disabled={busy}
                  showUploadList={false}
                  beforeUpload={file => {
                    if (form.getFieldValue("detail_md")?.trim()) {
                      modal.confirm({
                        title: "转换并替换当前详情？",
                        content: "转换成功后会回填编辑器，保存后才更新商品。",
                        okText: "转换",
                        cancelText: "取消",
                        onOk: () => importDocument(file)
                      });
                    } else {
                      void importDocument(file);
                    }
                    return Upload.LIST_IGNORE;
                  }}>
                  <Button
                    icon={<FileTextOutlined />}
                    loading={uploadBusy === "document"}>
                    导入 PDF 或 Word
                  </Button>
                </Upload>
              </div>
              <Form.Item
                name="detail_md"
                label="详情 Markdown">
                <MarkdownEditorField height="350px" />
              </Form.Item>
            </Form>
          </div>
        </section>

        <aside className="admin-product-aside">
          <section
            className="admin-panel"
            aria-labelledby="product-preview">
            <h2
              className="admin-panel-heading"
              id="product-preview">
              详情预览
            </h2>
            <div className="admin-panel-body">
              <MarkdownPreviewBox source={markdown ?? product.detail_md} />
            </div>
          </section>
          {isSuper && (
            <section
              className="admin-panel"
              aria-labelledby="product-owner">
              <h2
                className="admin-panel-heading"
                id="product-owner">
                商品负责人
              </h2>
              <div className="admin-panel-body admin-owner-row">
                {ownerError && (
                  <Alert
                    type="error"
                    title={ownerError}
                  />
                )}
                <label htmlFor="product-owner-select">当前或新负责人</label>
                <Select
                  id="product-owner-select"
                  value={ownerValue}
                  options={admins.map(item => ({ value: item.id, label: item.username }))}
                  onChange={setOwnerValue}
                  placeholder="未分配，由超级管理员接待"
                  showSearch={{ optionFilterProp: "label" }}
                />
                <Button
                  disabled={!ownerValue || ownerValue === product.owner_admin_id}
                  loading={assigning}
                  onClick={assignOwner}>
                  更新负责人
                </Button>
              </div>
            </section>
          )}
          <Button
            danger
            icon={<DeleteOutlined />}
            disabled={busy}
            onClick={() => {
              modal.confirm({
                title: `删除「${product.title}」？`,
                content: "商品将从展厅和管理列表移除，历史会话保留。",
                okText: "删除商品",
                okButtonProps: { danger: true },
                cancelText: "取消",
                onOk: async () => {
                  try {
                    await adminProductsApi.remove(productId);
                    message.success("商品已删除");
                    router.replace("/admin/products");
                  } catch (error) {
                    message.error(error instanceof Error ? error.message : "商品删除失败");
                  }
                }
              });
            }}>
            删除商品
          </Button>
        </aside>
      </div>
    </main>
  );
}

/**
 * 选择表单可编辑字段，避免保留上一次加载的可空值。
 * @param product 最新的商品信息。
 * @returns 表单初值。
 */
function productToFormValues(product: Product): ProductPayload {
  return {
    title: product.title,
    summary: product.summary,
    price: product.price ?? undefined,
    cover_url: product.cover_url || "",
    detail_md: product.detail_md,
    chat_policy: product.chat_policy
  };
}
