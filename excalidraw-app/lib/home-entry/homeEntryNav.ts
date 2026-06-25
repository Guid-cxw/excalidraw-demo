import type { KeyboardEvent } from "react";

import { confirmLeaveCanvasWhileGenerating } from "../design-assistant/canvasConversationGenerating";

import { ensureHomeApiKeyConfiguredOrPrompt } from "./homeDialogs";

/** 将 Enter / Space 当作点击（用于 role="button" 的非 button 容器） */
export const onActionKeyDown = (
  event: KeyboardEvent,
  action: () => void,
): void => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    action();
  }
};

/** 读取首页顶栏高度（与 html.home-entry-document 上 --home-header-height 一致） */
export const getHomeHeaderHeight = (): number => {
  const root = document.documentElement;
  const raw = getComputedStyle(root)
    .getPropertyValue("--home-header-height")
    .trim();
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : 56;
};

/** 离开画布回到首页（鉴权失败、历史列表不可用等） */
export const redirectToHomeEntry = (opts?: { force?: boolean }): void => {
  if (!opts?.force && !confirmLeaveCanvasWhileGenerating()) {
    return;
  }
  const base = import.meta.env.BASE_URL ?? "/qh/";
  const path = base.endsWith("/") ? `${base}home` : `${base}/home`;
  window.location.replace(`${window.location.origin}${path}`);
};

export const HOME_ENTRY_ROUTES = {
  home: "/home",
  items: "/items",
  canvas: "/canvas",
} as const;

/** 当前路由是否为首页（`/home`） */
export const isOnHomeEntryPage = (): boolean => {
  if (typeof window === "undefined") {
    return false;
  }
  const { pathname } = window.location;
  const homePath = HOME_ENTRY_ROUTES.home;
  return pathname === homePath || pathname.endsWith(homePath);
};

export const navigateToCanvas = (
  navigate: (path: string) => void,
  opts?: { project?: "new" | string },
) => {
  const project = opts?.project ?? "new";
  navigate(
    `${HOME_ENTRY_ROUTES.canvas}?project=${encodeURIComponent(project)}`,
  );
};

/** 首页打开已有项目：先校验 API Key，再跳转画布 */
export const openHbProjectOnHomeEntry = (
  navigate: (path: string) => void,
  projectId: string,
): void => {
  if (!ensureHomeApiKeyConfiguredOrPrompt()) {
    return;
  }
  navigateToCanvas(navigate, { project: projectId });
};
