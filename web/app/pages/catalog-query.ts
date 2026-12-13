/** 规范化并构造展厅目录和详情之间共享的 URL 查询条件。 */

export const catalogPageSize = 20;
export const catalogKeywordLimit = 100;

export const catalogSortOptions = [
  { value: "", label: "最近更新" },
  { value: "price_asc", label: "价格从低到高" },
  { value: "price_desc", label: "价格从高到低" }
] as const;

export type CatalogQuery = {
  keyword: string;
  sort: (typeof catalogSortOptions)[number]["value"];
  page: number;
};

type CatalogSearchParams = Partial<Record<keyof CatalogQuery, string | string[]>>;

/**
 * 读取单个参数值，兼容详情 404 从 URLSearchParams 读取的数组。
 * @param value 单值或重复的查询参数。
 * @returns 唯一的参数值，缺失或重复时返回 undefined。
 */
function singleValue(value: string | string[] | undefined): string | undefined {
  if (!Array.isArray(value)) return value;
  return value.length === 1 ? value[0] : undefined;
}

/**
 * 从 URL 提取目录条件。重复值和不支持的值按默认值处理。
 * @param params App Router 提供的查询字符串键值。
 * @returns 可传给公开商品接口的目录条件。
 */
export function readCatalogQuery(params: CatalogSearchParams): CatalogQuery {
  const keyword = singleValue(params.keyword)?.trim().slice(0, catalogKeywordLimit).trimEnd() ?? "";
  const sortValue = singleValue(params.sort);
  const sort = catalogSortOptions.find(({ value }) => value === sortValue)?.value ?? "";
  const pageValue = singleValue(params.page);
  const page = pageValue && /^\d+$/.test(pageValue) ? Number(pageValue) : 1;
  return { keyword, sort, page: Number.isSafeInteger(page) && page > 0 ? page : 1 };
}

/**
 * 生成用于分享、翻页或返回目录的相对链接。仅保留有效的目录条件。
 * @param query 已规范化的目录条件。
 * @param productId 可选的商品 ID，省略时链接至目录区。
 * @returns 展厅目录或指定商品详情的相对地址。
 */
export function catalogHref(query: CatalogQuery, productId?: string): string {
  const params = new URLSearchParams();
  if (query.keyword) params.set("keyword", query.keyword);
  if (query.sort) params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  const search = params.toString();
  const path = productId ? `/products/${encodeURIComponent(productId)}` : "/products";
  return path + (search ? `?${search}` : "") + (productId ? "" : "#catalog");
}
