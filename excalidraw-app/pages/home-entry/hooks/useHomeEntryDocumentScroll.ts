import { useEffect } from "react";

const HOME_ENTRY_DOCUMENT_CLASS = "home-entry-document";

/**
 * 画布页在 index.html 中锁定了 html/body overflow:hidden。
 * 首页需要恢复文档级滚动。
 */
export const useHomeEntryDocumentScroll = () => {
  useEffect(() => {
    document.documentElement.classList.add(HOME_ENTRY_DOCUMENT_CLASS);
    return () => {
      document.documentElement.classList.remove(HOME_ENTRY_DOCUMENT_CLASS);
    };
  }, []);
};
