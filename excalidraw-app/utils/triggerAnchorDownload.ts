const DOWNLOAD_ANCHOR_HIDE =
  "position:fixed;inset:0;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none;";

/** 通过 `<a download>` 触发保存，不发起额外 fetch（避免跨域） */
export function triggerAnchorDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.setAttribute("tabindex", "-1");
  a.setAttribute("aria-hidden", "true");
  a.rel = "noopener noreferrer";
  a.style.cssText = DOWNLOAD_ANCHOR_HIDE;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
