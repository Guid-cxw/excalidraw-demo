import { isAppV1ApiKeyConfigured } from "../app/appClientUtils";
import { isAppUserLoggedIn } from "../app/appUser";

/** 本页加载周期内关闭标记（F5 刷新后重置） */
function createThisLoadDismissFlag() {
  let dismissed = false;
  return {
    wasDismissed: () => dismissed,
    markDismissed: () => {
      dismissed = true;
    },
  };
}

/** 由 `HomeApiKeyRequiredDialog` 监听；未配置 API Key 时通过此事件打开提示弹窗 */
export const HOME_API_KEY_REQUIRED_DIALOG_OPEN_EVENT =
  "excalidraw-app-open-home-api-key-required-dialog" as const;

export function requestOpenHomeApiKeyRequiredDialog(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(
    new CustomEvent(HOME_API_KEY_REQUIRED_DIALOG_OPEN_EVENT),
  );
}

/** 未登录时打开登录弹窗并返回 false */
export function ensureHomeUserLoggedInOrPrompt(): boolean {
  if (isAppUserLoggedIn()) {
    return true;
  }
  requestOpenHomeLoginDialog();
  return false;
}

/** 未配置 API Key 时打开提示弹窗并返回 false */
export function ensureHomeApiKeyConfiguredOrPrompt(): boolean {
  if (isAppV1ApiKeyConfigured()) {
    return true;
  }
  requestOpenHomeApiKeyRequiredDialog();
  return false;
}

const homeLoginPromoDismiss = createThisLoadDismissFlag();

export const wasHomeLoginPromoDismissedThisLoad = (): boolean =>
  homeLoginPromoDismiss.wasDismissed();

export const markHomeLoginPromoDismissedThisLoad = (): void => {
  homeLoginPromoDismiss.markDismissed();
};

const homePromoBannerDismiss = createThisLoadDismissFlag();

export const wasHomePromoBannerDismissedThisLoad = (): boolean =>
  homePromoBannerDismiss.wasDismissed();

export const markHomePromoBannerDismissedThisLoad = (): void => {
  homePromoBannerDismiss.markDismissed();
};

/** 由 `HomeLoginDialog` 监听；侧栏「个人中心」等通过此事件打开弹窗 */
export const HOME_LOGIN_DIALOG_OPEN_EVENT =
  "excalidraw-app-open-home-login-dialog" as const;

export function requestOpenHomeLoginDialog(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new CustomEvent(HOME_LOGIN_DIALOG_OPEN_EVENT));
}

/** v1 鉴权失效后跳转首页时写入；`HomeLoginDialog` 挂载后消费并打开弹窗 */
export const HOME_LOGIN_DIALOG_AFTER_AUTH_LOSS_KEY =
  "excalidraw-app-home-login-after-auth-loss" as const;

export function markHomeLoginDialogAfterAuthLoss(): void {
  if (typeof sessionStorage === "undefined") {
    return;
  }
  try {
    sessionStorage.setItem(HOME_LOGIN_DIALOG_AFTER_AUTH_LOSS_KEY, "1");
  } catch {
    // ignore quota / private mode
  }
}

export function consumeHomeLoginDialogAfterAuthLoss(): boolean {
  if (typeof sessionStorage === "undefined") {
    return false;
  }
  try {
    const value = sessionStorage.getItem(HOME_LOGIN_DIALOG_AFTER_AUTH_LOSS_KEY);
    if (value === "1") {
      sessionStorage.removeItem(HOME_LOGIN_DIALOG_AFTER_AUTH_LOSS_KEY);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function isValidCnMobilePhone(phone: string): boolean {
  return /^1\d{10}$/.test(phone.trim());
}

export function normalizeCnMobilePhoneInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 11);
}

/** 由 `HomeCreditsDetailDialog` 监听；个人中心「积分明细」通过此事件打开 */
export const HOME_CREDITS_DETAIL_DIALOG_OPEN_EVENT =
  "excalidraw-app-open-home-credits-detail-dialog" as const;

export function requestOpenHomeCreditsDetailDialog(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new CustomEvent(HOME_CREDITS_DETAIL_DIALOG_OPEN_EVENT));
}
