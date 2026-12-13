/** 使用原生 GET 表单，在交互脚本加载前也能重试展厅请求。 */
import styles from "../pages/gallery.module.css";
import { ReloadOutlined } from "./GalleryIcons";

/**
 * 渲染供展厅空态区使用的重新加载按钮。
 * @param props 当前页面的相对地址及查询条件。
 * @returns 保留当前 URL 的重试按钮。
 */
export function GalleryReloadButton({ href }: { href: string }) {
  const url = new URL(href, "http://gallery.invalid");

  return (
    <form
      method="get"
      action={url.pathname}>
      {Array.from(url.searchParams, ([name, value]) => (
        <input
          key={name}
          type="hidden"
          name={name}
          value={value}
        />
      ))}
      <button
        type="submit"
        className={styles.secondaryAction}>
        <ReloadOutlined aria-hidden="true" /> 重新加载
      </button>
    </form>
  );
}
