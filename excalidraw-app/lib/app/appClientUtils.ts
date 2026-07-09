import type { AppState } from "@excalidraw/excalidraw/types";

import { STORAGE_KEYS } from "../../app_constants";

import { runOnClearAppV1AuthTokenHooks } from "./appV1AuthClearHooks";
import { normalizeApiImageDataUrl } from "./designAssistantCanvasImage";

// ---------------------------------------------------------------------------
// v1 API Key（localStorage，由首页 HomeApiKeyConfigDialog 读写；鉴权已改由 Bearer token）
// ---------------------------------------------------------------------------

/** 由首页 `HomeApiKeyConfigDialog` 监听；`HomeEntryPage` 等通过此事件打开弹窗 */
export const APP_V1_API_KEY_CONFIG_OPEN_EVENT =
  "excalidraw-app-open-v1-api-key-config" as const;

export function requestOpenAppV1ApiKeyConfig(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new CustomEvent(APP_V1_API_KEY_CONFIG_OPEN_EVENT));
}

/** localStorage 中是否已保存 API Key（含脱敏展示值） */
export function isAppV1ApiKeyConfigured(): boolean {
  return readAppV1ApiKeyFromLocalStorage().trim().length > 0;
}

/** 保留前 4 位与后 4 位，中间字符替换为 `*` 后写入 localStorage */
export function maskAppV1ApiKeyForLocalStorage(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 8) {
    return trimmed;
  }
  const prefix = trimmed.slice(0, 4);
  const suffix = trimmed.slice(-4);
  const middleLength = trimmed.length - 8;
  return `${prefix}${"*".repeat(middleLength)}${suffix}`;
}

/** 判断 localStorage 中的 API Key 是否为脱敏展示值 */
export function isMaskedAppV1ApiKey(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length <= 8) {
    return false;
  }
  const middle = trimmed.slice(4, -4);
  return middle.length > 0 && /^\*+$/.test(middle);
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
    } else {
      localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_API_KEY);
    }
  } catch {
    // ignore quota / private mode
  }
}

export function clearAppV1ApiKeyFromLocalStorage(): void {
  writeAppV1ApiKeyToLocalStorage("");
}

// ---------------------------------------------------------------------------
// v1 Bearer Token（localStorage，手机号登录后写入）
// ---------------------------------------------------------------------------

export function readAppV1AuthTokenFromLocalStorage(): string {
  if (typeof localStorage === "undefined") {
    return "";
  }
  try {
    return (
      localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_AUTH_TOKEN) ?? ""
    );
  } catch {
    return "";
  }
}

export function readAppV1AuthTokenTypeFromLocalStorage(): string {
  if (typeof localStorage === "undefined") {
    return "";
  }
  try {
    return (
      localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_AUTH_TOKEN_TYPE) ??
      ""
    );
  } catch {
    return "";
  }
}

export function readAppV1RefreshTokenFromLocalStorage(): string {
  if (typeof localStorage === "undefined") {
    return "";
  }
  try {
    return (
      localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_REFRESH_TOKEN) ??
      ""
    );
  } catch {
    return "";
  }
}

export function readAppV1UserPhoneFromLocalStorage(): string {
  if (typeof localStorage === "undefined") {
    return "";
  }
  try {
    return (
      localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_USER_PHONE) ?? ""
    );
  } catch {
    return "";
  }
}

export function writeAppV1AuthTokenToLocalStorage(
  accessToken: string,
  tokenType = "Bearer",
  phone: string,
  refreshToken?: string,
): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    const trimmedAccessToken = accessToken.trim();
    const trimmedType = tokenType.trim() || "Bearer";
    const trimmedPhone = phone?.trim() ?? "";
    const trimmedRefreshToken = refreshToken?.trim() ?? "";
    if (trimmedAccessToken) {
      localStorage.setItem(
        STORAGE_KEYS.LOCAL_STORAGE_APP_V1_AUTH_TOKEN,
        trimmedAccessToken,
      );
      localStorage.setItem(
        STORAGE_KEYS.LOCAL_STORAGE_APP_V1_AUTH_TOKEN_TYPE,
        trimmedType,
      );
      if (trimmedRefreshToken) {
        localStorage.setItem(
          STORAGE_KEYS.LOCAL_STORAGE_APP_V1_REFRESH_TOKEN,
          trimmedRefreshToken,
        );
      } else {
        localStorage.removeItem(
          STORAGE_KEYS.LOCAL_STORAGE_APP_V1_REFRESH_TOKEN,
        );
      }
      if (trimmedPhone) {
        localStorage.setItem(
          STORAGE_KEYS.LOCAL_STORAGE_APP_V1_USER_PHONE,
          trimmedPhone,
        );
      } else {
        localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_USER_PHONE);
      }
    } else {
      clearAppV1AuthTokenFromLocalStorage();
    }
  } catch {
    // ignore quota / private mode
  }
}

export function clearAppV1AuthTokenFromLocalStorage(): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_AUTH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_REFRESH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_AUTH_TOKEN_TYPE);
    localStorage.removeItem(STORAGE_KEYS.LOCAL_STORAGE_APP_V1_USER_PHONE);
  } catch {
    // ignore
  }
  runOnClearAppV1AuthTokenHooks();
}

/** `Authorization` 请求头值，形如 `Bearer eyJ...` */
export function buildV1AuthorizationHeaderValue(): string {
  const token = readAppV1AuthTokenFromLocalStorage().trim();
  if (!token) {
    return "";
  }
  const tokenType = readAppV1AuthTokenTypeFromLocalStorage().trim() || "Bearer";
  return `${tokenType} ${token}`;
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

const IMAGE_EXTENSION_BY_MIME: Record<string, string> = {
  "image/avif": "avif",
  "image/bmp": "bmp",
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/svg+xml": "svg",
  "image/webp": "webp",
};

function extensionFromMimeType(mimeType: string): string {
  return IMAGE_EXTENSION_BY_MIME[mimeType.trim().toLowerCase()] ?? "";
}

function extensionFromDataUrl(dataUrl: string): string {
  const match = dataUrl.trim().match(/^data:([^;,]+)[;,]/i);
  return match ? extensionFromMimeType(match[1]) : "";
}

function hasFileExtension(filename: string): boolean {
  return /\.[a-z0-9]{2,5}$/i.test(filename.trim());
}

export function filenameWithMimeExtension(
  filename: string,
  mimeType: string,
): string {
  const trimmed = filename.trim();
  if (!trimmed || hasFileExtension(trimmed)) {
    return trimmed || "download";
  }

  const extension = extensionFromMimeType(mimeType);
  return extension ? `${trimmed}.${extension}` : trimmed;
}

export function filenameWithDataUrlExtension(
  filename: string,
  dataUrl: string,
): string {
  const trimmed = filename.trim();
  if (!trimmed || hasFileExtension(trimmed)) {
    return trimmed || "download";
  }

  const extension = extensionFromDataUrl(dataUrl);
  return extension ? `${trimmed}.${extension}` : trimmed;
}

export function triggerAnchorDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.setAttribute("tabindex", "-1");
  a.setAttribute("aria-hidden", "true");
  a.rel = "noopener noreferrer";
  a.style.cssText =
    "position:fixed;inset:0;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none;";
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

/** 从存储恢复的场景载入画布时不保留选中/裁剪等焦点状态（如 F5 刷新后）。 */
export const appStateWithoutFocusSelection = <T extends Partial<AppState>>(
  appState: T,
): T => ({
  ...appState,
  selectedElementIds: {},
  selectedGroupIds: {},
  previousSelectedElementIds: {},
  selectedLinearElement: null,
  croppingElementId: null,
  isCropping: false,
  editingGroupId: null,
});
