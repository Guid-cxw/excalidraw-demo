import { refreshHbUserAccessToken } from "../../api/v1RefreshToken";
import { API_V1 } from "../../api/v1Endpoints";
import { markHomeLoginDialogAfterAuthLoss } from "../home-entry/homeDialogs";
import {
  isOnHomeEntryPage,
  redirectToHomeEntry,
} from "../home-entry/homeEntryNav";

import {
  buildV1AuthorizationHeaderValue,
  readAppV1RefreshTokenFromLocalStorage,
} from "./appClientUtils";
import { registerOnClearAppV1AuthTokenHook } from "./appV1AuthClearHooks";
import {
  clearPersistentAppOverlayToast,
  showPersistentAppOverlayToast,
} from "./appToast";
import { logoutAppUserSession } from "./appUser";

/** v1 鉴权失效并已触发登出回首页时抛出，调用方勿再展示错误态 */
export class V1UnauthorizedRedirectError extends Error {
  constructor(message?: string) {
    super(message ?? "v1 unauthorized redirect");
    this.name = "V1UnauthorizedRedirectError";
  }
}

export const isV1UnauthorizedRedirectError = (
  error: unknown,
): error is V1UnauthorizedRedirectError =>
  error instanceof V1UnauthorizedRedirectError;

/** 401 鉴权失效；画布 `App.tsx` 监听以关闭设计助手面板 */
export const APP_V1_UNAUTHORIZED_EVENT =
  "excalidraw-app-v1-unauthorized" as const;

const UNAUTHORIZED_REDIRECT_DELAY_SEC = 3;

/** 401 由调用方自行处理，不走 refresh / 登出 */
const V1_AUTH_EXEMPT_URLS: readonly string[] = [
  API_V1.HB_USER_LOGIN,
  API_V1.HB_USER_SEND_LOGIN_CODE,
];

let unauthorizedHandlingStarted = false;
let refreshAccessTokenPromise: Promise<boolean> | null = null;
/** refresh 已失败时跳过后续 refresh，避免并发 401 重复触发登出流程 */
let refreshAccessTokenKnownFailed = false;
let unauthorizedCountdownTimerId: number | null = null;

const clearUnauthorizedCountdownTimer = (): void => {
  if (typeof window === "undefined" || unauthorizedCountdownTimerId === null) {
    unauthorizedCountdownTimerId = null;
    return;
  }
  window.clearTimeout(unauthorizedCountdownTimerId);
  unauthorizedCountdownTimerId = null;
};

const showUnauthorizedCountdownToast = (message: string): void => {
  showPersistentAppOverlayToast(message, "warning", Infinity);
};

const resetV1UnauthorizedModuleState = (): void => {
  unauthorizedHandlingStarted = false;
  refreshAccessTokenKnownFailed = false;
  refreshAccessTokenPromise = null;
  clearUnauthorizedCountdownTimer();
  clearPersistentAppOverlayToast();
};

registerOnClearAppV1AuthTokenHook(resetV1UnauthorizedModuleState);

/** 401：Toast 倒计时 → 登出并回首页打开登录弹窗（并发 401 只处理一次） */
const handleV1UnauthorizedResponse = (): never => {
  if (unauthorizedHandlingStarted) {
    throw new V1UnauthorizedRedirectError();
  }
  unauthorizedHandlingStarted = true;

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(APP_V1_UNAUTHORIZED_EVENT));

    const onHomePage = isOnHomeEntryPage();
    const finish = (): void => {
      clearUnauthorizedCountdownTimer();
      clearPersistentAppOverlayToast();
      logoutAppUserSession();
      markHomeLoginDialogAfterAuthLoss();
      if (onHomePage) {
        window.location.reload();
      } else {
        redirectToHomeEntry({ force: true });
      }
    };

    const tick = (secondsLeft: number): void => {
      showUnauthorizedCountdownToast(
        onHomePage
          ? `登录已过期，${secondsLeft} 秒后刷新页面`
          : `登录已过期，${secondsLeft} 秒后跳转首页`,
      );
      if (secondsLeft <= 1) {
        unauthorizedCountdownTimerId = window.setTimeout(finish, 1000);
        return;
      }
      unauthorizedCountdownTimerId = window.setTimeout(
        () => tick(secondsLeft - 1),
        1000,
      );
    };
    tick(UNAUTHORIZED_REDIRECT_DELAY_SEC);
  }

  throw new V1UnauthorizedRedirectError();
};

const ensureRefreshedAccessToken = (): Promise<boolean> => {
  if (refreshAccessTokenKnownFailed) {
    return Promise.resolve(false);
  }
  if (!refreshAccessTokenPromise) {
    refreshAccessTokenPromise = refreshHbUserAccessToken()
      .then((refreshed) => {
        refreshAccessTokenKnownFailed = !refreshed;
        return refreshed;
      })
      .finally(() => {
        refreshAccessTokenPromise = null;
      });
  }
  return refreshAccessTokenPromise;
};

/**
 * v1 通用 fetch：
 * - 登录/发码 401：原样返回，由调用方处理
 * - 无 refresh_token 或 refresh 失败：3 秒后登出并回首页打开登录弹窗
 * - 其他接口 401：refresh 后重放原请求（并发 401 共享一次 refresh）；仍 401 则登出
 */
export async function v1Fetch(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status !== 401) {
    return res;
  }

  if (V1_AUTH_EXEMPT_URLS.includes(url)) {
    return res;
  }

  if (
    refreshAccessTokenKnownFailed ||
    !readAppV1RefreshTokenFromLocalStorage().trim()
  ) {
    handleV1UnauthorizedResponse();
  }

  if (!(await ensureRefreshedAccessToken())) {
    handleV1UnauthorizedResponse();
  }

  const authorization = buildV1AuthorizationHeaderValue();
  const retryInit: RequestInit = { ...init };
  if (authorization) {
    const headers = new Headers(init?.headers);
    headers.set("Authorization", authorization);
    retryInit.headers = headers;
  }

  const retryRes = await fetch(url, retryInit);
  if (retryRes.status === 401) {
    handleV1UnauthorizedResponse();
  }
  return retryRes;
}
