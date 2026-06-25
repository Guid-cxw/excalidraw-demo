import {
  readAppV1RefreshTokenFromLocalStorage,
  readAppV1UserPhoneFromLocalStorage,
  writeAppV1AuthTokenToLocalStorage,
} from "../lib/app/appClientUtils";

import { API_V1 } from "./v1Endpoints";

type HbUserRefreshTokenApiResponse = {
  success: boolean;
  message: string;
  data: {
    access_token?: string;
    refresh_token?: string;
    token_type?: string;
    phone?: string;
  } | null;
};

/** 用 refresh_token 换新 access_token；成功写入 localStorage 并返回 true */
export async function refreshHbUserAccessToken(): Promise<boolean> {
  const refreshToken = readAppV1RefreshTokenFromLocalStorage().trim();
  if (!refreshToken) {
    return false;
  }

  const res = await fetch(API_V1.HB_USER_REFRESH_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok || res.status === 401) {
    return false;
  }

  let json: HbUserRefreshTokenApiResponse;
  try {
    json = (await res.json()) as HbUserRefreshTokenApiResponse;
  } catch {
    return false;
  }

  if (json.success !== true) {
    return false;
  }

  const accessToken = json.data?.access_token?.trim();
  if (!accessToken) {
    return false;
  }

  writeAppV1AuthTokenToLocalStorage(
    accessToken,
    json.data?.token_type?.trim() || "Bearer",
    json.data?.phone?.trim() || readAppV1UserPhoneFromLocalStorage(),
    json.data?.refresh_token?.trim() || refreshToken,
  );
  return true;
}
