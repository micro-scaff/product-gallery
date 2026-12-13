"use client";

/** 从缺少服务端路由参数的商品 404 页面恢复目录地址及历史咨询入口。 */
import { ArrowLeftOutlined } from "@ant-design/icons";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { catalogHref, readCatalogQuery } from "../pages/catalog-query";
import styles from "../pages/gallery.module.css";
import { ProductConsultation } from "./ProductConsultation";

/**
 * 显示回到在售商品目录的链接。
 * @param props 当前详情关联的目录地址。
 * @returns 返回目录的可访问链接。
 */
export function ProductBackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className={styles.back}
      prefetch={false}>
      <ArrowLeftOutlined aria-hidden="true" /> 返回在售商品
    </Link>
  );
}

/**
 * 将详情路径还原为商品 ID，供私网用户查阅已有的历史咨询。
 * @param pathname 当前页面路径。
 * @returns 解码后的商品 ID，路径无效时返回空字符串。
 */
function productIdFromPath(pathname: string): string {
  const match = pathname.match(/^\/products\/([^/]+)\/?$/);
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return "";
  }
}

/**
 * 渲染保持目录条件的返回链接。
 * @returns 可回到原查询结果的链接。
 */
export function UnavailableProductBackLink() {
  const params = useSearchParams();
  const query = readCatalogQuery({
    keyword: params.getAll("keyword"),
    sort: params.getAll("sort"),
    page: params.getAll("page")
  });
  return <ProductBackLink href={catalogHref(query)} />;
}

/**
 * 为允许历史咨询的展厅还原下架商品的会话入口。
 * @returns 历史咨询入口，无法定位商品时返回 null。
 */
export function UnavailableProductHistory() {
  const productId = productIdFromPath(usePathname());
  return productId ? (
    <ProductConsultation
      productId={productId}
      historyOnly
    />
  ) : null;
}
