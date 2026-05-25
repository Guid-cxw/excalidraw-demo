import { STORAGE_KEYS } from "../app_constants";
import { normalizeApiImageDataUrl } from "./designAssistantCanvasImage";

// ---------------------------------------------------------------------------
// v1 API Key（localStorage，与「配置apikey」弹窗一致）
// ---------------------------------------------------------------------------

export function isAppV1ApiKeyConfigured(): boolean {
  return readAppV1ApiKeyFromLocalStorage().trim().length > 0;
}

/** 由 `AppApiKeyConfigControl` 监听，用于在未配置时主动打开配置弹窗 */
export const APP_V1_API_KEY_CONFIG_OPEN_EVENT =
  "excalidraw-app-open-v1-api-key-config" as const;

export function requestOpenAppV1ApiKeyConfig(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new CustomEvent(APP_V1_API_KEY_CONFIG_OPEN_EVENT));
}

/** 由设计助手等监听：用户保存了非空 API Key 后刷新历史列表等 */
export const APP_V1_API_KEY_CONFIGURED_EVENT =
  "excalidraw-app-v1-api-key-configured" as const;

export function notifyAppV1ApiKeyConfigured(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new CustomEvent(APP_V1_API_KEY_CONFIGURED_EVENT));
}

export function readAppV1ApiKeyFromLocalStorage(): string {
  if (typeof localStorage === "undefined") {
    return "";
  }
  try {
    return (
      localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_API_KEY) ?? ""
    );
  } catch {
    return "";
  }
}

export function writeAppV1ApiKeyToLocalStorage(value: string): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    const trimmed = value.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_API_KEY, trimmed);
      notifyAppV1ApiKeyConfigured();
    } else {
      localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_API_KEY);
    }
  } catch {
    // ignore quota / private mode
  }
}

// ---------------------------------------------------------------------------
// 客户端唯一 id（仅用于 UI 状态关联等，与 v1 鉴权请求头无关）
// ---------------------------------------------------------------------------

export function randomUuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ---------------------------------------------------------------------------
// 下载（`<a download>`，不额外 fetch，避免跨域）
// ---------------------------------------------------------------------------

const DOWNLOAD_ANCHOR_HIDE =
  "position:fixed;inset:0;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none;";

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

function canSameOriginAnchorDownload(url: string): boolean {
  if (url.startsWith("data:") || url.startsWith("blob:")) {
    return true;
  }
  try {
    return new URL(url, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * 下载外链资源：跨域时 fetch 为 blob 再触发保存；`data:` / `blob:` / 同源直链仍走 `<a download>`。
 */
export async function downloadUrlAsFile(
  url: string,
  filename: string,
): Promise<boolean> {
  const href = url.trim();
  if (!href) {
    return false;
  }

  if (canSameOriginAnchorDownload(href)) {
    triggerAnchorDownload(href, filename);
    return true;
  }

  try {
    const res = await fetch(href, { mode: "cors" });
    if (!res.ok) {
      return false;
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      triggerAnchorDownload(objectUrl, filename);
      return true;
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    }
  } catch {
    return false;
  }
}

/** 用接口 `dataUrl` / 历史 `dataBase` 同步触发下载（须在用户点击栈内调用）。 */
export function tryDownloadDesignAssistantApiDataUrl(
  apiDataUrl: string | undefined,
  filename: string,
): boolean {
  const raw = apiDataUrl?.trim();
  if (!raw) {
    return false;
  }
  try {
    triggerAnchorDownload(normalizeApiImageDataUrl(raw), filename);
    return true;
  } catch {
    return false;
  }
}

/**
 * 设计助手对话框内成图下载：优先 `apiDataUrl`（与画布 dataUrl 同源），否则拉取展示用外链。
 */
export async function downloadDesignAssistantAsset(options: {
  filename: string;
  displayUrl: string;
  apiDataUrl?: string;
}): Promise<boolean> {
  if (
    tryDownloadDesignAssistantApiDataUrl(options.apiDataUrl, options.filename)
  ) {
    return true;
  }
  return downloadUrlAsFile(options.displayUrl, options.filename);
}
