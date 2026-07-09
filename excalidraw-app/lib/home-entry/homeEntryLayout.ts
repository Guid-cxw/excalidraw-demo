/** 读取首页顶栏高度（与 html.home-entry-document 上 --home-header-height 一致） */
export const getHomeHeaderHeight = (): number => {
  const root = document.documentElement;
  const raw = getComputedStyle(root).getPropertyValue("--home-header-height").trim();
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : 56;
};
