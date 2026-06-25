import { fetchHbUserApiKeyBalance } from "../../api/v1";

import {
  clearAppV1AuthTokenFromLocalStorage,
  clearAppV1ApiKeyFromLocalStorage,
  readAppV1AuthTokenFromLocalStorage,
} from "./appClientUtils";

/** 积分余额变更（`HomeUserCenterPopover` 等订阅） */
export const APP_V1_USER_BALANCE_CHANGED_EVENT =
  "excalidraw-app-v1-user-balance-changed" as const;

export type AppV1UserBalanceSnapshot = {
  balancePoints: number | null;
  balanceAmount: number | null;
};

let sessionUserBalance: AppV1UserBalanceSnapshot | null = null;

export function normalizeAppV1UserBalance(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number.parseFloat(value.trim());
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return null;
}

/** 当前页会话内的积分/余额（不写入 localStorage） */
export function readAppV1UserBalanceFromSession(): AppV1UserBalanceSnapshot | null {
  return sessionUserBalance;
}

export function setAppV1UserBalanceInSession(
  balance: AppV1UserBalanceSnapshot | null,
): void {
  sessionUserBalance = balance;
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(
    new CustomEvent(APP_V1_USER_BALANCE_CHANGED_EVENT, { detail: { balance } }),
  );
}

export function updateAppV1UserBalanceFromApiDecreaseOnly(data: {
  balance?: unknown;
  balance_points?: unknown;
}): void {
  const nextBalancePoints = normalizeAppV1UserBalance(data.balance_points);
  if (nextBalancePoints === null) {
    return;
  }

  const currentBalance = readAppV1UserBalanceFromSession();
  const currentBalancePoints = currentBalance?.balancePoints ?? null;
  if (
    currentBalancePoints === null ||
    currentBalancePoints <= nextBalancePoints
  ) {
    return;
  }

  const nextBalanceAmount = normalizeAppV1UserBalance(data.balance);
  setAppV1UserBalanceInSession({
    balancePoints: nextBalancePoints,
    balanceAmount: nextBalanceAmount ?? currentBalance?.balanceAmount ?? null,
  });
}

export function clearAppV1UserBalanceInSession(): void {
  setAppV1UserBalanceInSession(null);
}

let startupBalanceLoadStarted = false;

/** 应用启动后拉取一次积分；失败或空值时会话内保持 `null`（UI 展示 `--`） */
export async function loadAppUserBalanceOnStartup(): Promise<void> {
  if (startupBalanceLoadStarted) {
    return;
  }
  startupBalanceLoadStarted = true;

  if (!readAppV1AuthTokenFromLocalStorage().trim()) {
    return;
  }

  try {
    const balance = await fetchHbUserApiKeyBalance();
    setAppV1UserBalanceInSession(balance);
  } catch (error) {
    console.error("[hb/user/api-key/balance/query]", error);
    setAppV1UserBalanceInSession(null);
  }
}

export function isAppUserLoggedIn(): boolean {
  return readAppV1AuthTokenFromLocalStorage().trim().length > 0;
}

/** 登录态变更（登录/退出后通知首页组件刷新，无需整页 reload） */
export const APP_USER_SESSION_CHANGED_EVENT =
  "excalidraw-app-user-session-changed" as const;

export function notifyAppUserSessionChanged(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new CustomEvent(APP_USER_SESSION_CHANGED_EVENT));
}

export function readAppV1UserCreditsBalance(): AppV1UserBalanceSnapshot | null {
  return readAppV1UserBalanceFromSession();
}

export type AppV1UserBalanceDisplayParts = {
  points: string | null;
  amount: string | null;
};

export function resolveAppV1UserBalanceDisplayParts(
  balance: AppV1UserBalanceSnapshot | null | undefined,
): AppV1UserBalanceDisplayParts {
  if (!balance) {
    return { points: null, amount: null };
  }

  const { balancePoints, balanceAmount } = balance;
  return {
    points: balancePoints !== null ? String(balancePoints) : null,
    amount: balanceAmount !== null ? String(balanceAmount) : null,
  };
}

export function logoutAppUserSession(): void {
  clearAppV1AuthTokenFromLocalStorage();
  clearAppV1ApiKeyFromLocalStorage();
  clearAppV1UserBalanceInSession();
  notifyAppUserSessionChanged();
}
