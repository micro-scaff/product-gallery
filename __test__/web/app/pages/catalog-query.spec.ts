/** 验证展厅目录链接的参数规范化及往返保留。 */
import { catalogHref, catalogKeywordLimit, readCatalogQuery } from "@/app/pages/catalog-query";

it("规范中文关键字并在详情和返回目录链接保留条件", () => {
  const query = readCatalogQuery({
    keyword: "  瓷器 A&B  ",
    sort: "price_desc",
    page: "2"
  });
  const toDetail = new URL(catalogHref(query, "prd_a"), "https://gallery.example");
  const toCatalog = new URL(catalogHref(query), "https://gallery.example");

  expect(toDetail.pathname).toBe("/products/prd_a");
  expect(toDetail.searchParams.get("keyword")).toBe("瓷器 A&B");
  expect(toDetail.searchParams.get("sort")).toBe("price_desc");
  expect(toDetail.searchParams.get("page")).toBe("2");
  expect(toDetail.search).toBe(toCatalog.search);
  expect(toCatalog.hash).toBe("#catalog");
});

it("舍弃重复的查询键、未知排序及不安全页码", () => {
  const query = readCatalogQuery({
    keyword: ["茶杯", "陶壶"],
    sort: "price__unknown",
    page: "9007199254740992"
  });

  expect(query).toEqual({ keyword: "", sort: "", page: 1 });
  expect(catalogHref(query)).toBe("/products#catalog");
  expect(readCatalogQuery({ page: ["2", "3"] }).page).toBe(1);
  expect(readCatalogQuery({ page: "0" }).page).toBe(1);
  expect(readCatalogQuery({ page: "2.5" }).page).toBe(1);
});

it("限制手写 URL 的关键字长度，并在清除页码时保留其余条件", () => {
  const query = readCatalogQuery({
    keyword: ["瓷".repeat(catalogKeywordLimit + 5)],
    sort: ["price_asc"]
  });
  const href = new URL(catalogHref(query), "https://gallery.example");

  expect(href.searchParams.get("keyword")).toHaveLength(catalogKeywordLimit);
  expect(href.searchParams.get("sort")).toBe("price_asc");
  expect(href.searchParams.has("page")).toBe(false);
});
