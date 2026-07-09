const ADJUST_OVERLAYS_HOST_CLASS =
  "design-assistant-image-adjust-overlays-host";

/**
 * 调整预览挂载点：插在 static 与 interactive 画布之间，叠放与 static 同级、低于手柄层。
 * 找不到编辑器容器时回退到 document.body（与历史 body Portal 行为一致）。
 */
export function getDesignAssistantImageAdjustPortalHost(): HTMLElement {
  const container = document.querySelector<HTMLElement>(
    ".excalidraw.excalidraw-container",
  );
  const interactive = container?.querySelector<HTMLCanvasElement>(
    "canvas.excalidraw__canvas.interactive",
  );

  if (container && interactive) {
    let host = container.querySelector<HTMLElement>(
      `.${ADJUST_OVERLAYS_HOST_CLASS}`,
    );
    if (!host) {
      host = document.createElement("div");
      host.className = ADJUST_OVERLAYS_HOST_CLASS;
      container.insertBefore(host, interactive);
    }
    return host;
  }

  return document.body;
}
