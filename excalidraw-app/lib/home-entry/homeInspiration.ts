import {
  fetchHbConfigList,
  formatV1RequestError,
  postHbConfigClick,
  postHbConfigFavorite,
} from "../../api/v1";
import { appJotaiStore, atom } from "../../app-jotai";
import { isAbortError } from "../design-assistant/designAssistantUtils";

import type { HbConfigListItem } from "../../api/v1";

/** 根据灵感区容器实际宽度计算列数（非视口，避免误判） */
export const getInspirationColumnCount = (containerWidth: number): number => {
  if (containerWidth < 1) {
    return 5;
  }
  if (containerWidth < 640) {
    return 2;
  }
  if (containerWidth < 960) {
    return 3;
  }
  if (containerWidth < 1200) {
    return 4;
  }
  return 5;
};

/** 按当前列高贪心分配，避免高图集中到同一列导致瀑布流失衡 */
export const distributeInspirationItems = <T>(
  items: readonly T[],
  columnCount: number,
  getItemHeight?: (item: T, index: number) => number,
): T[][] => {
  const count = Math.max(1, columnCount);
  const columns: T[][] = Array.from({ length: count }, () => []);
  const columnHeights = Array.from({ length: count }, () => 0);

  items.forEach((item, index) => {
    let targetColumn = 0;
    for (let i = 1; i < count; i += 1) {
      if (columnHeights[i]! < columnHeights[targetColumn]!) {
        targetColumn = i;
      }
    }

    const measuredHeight = getItemHeight?.(item, index) ?? 1;
    const normalizedHeight =
      Number.isFinite(measuredHeight) && measuredHeight > 0
        ? measuredHeight
        : 1;

    columns[targetColumn]!.push(item);
    columnHeights[targetColumn]! += normalizedHeight;
  });

  return columns;
};

/** 灵感发现每页条数 */
export const HOME_INSPIRATION_PAGE_SIZE = 20;

/** 首页灵感列表（由 `/api/v1/hb/config/list` 按当前 `label_code` 拉取） */
export const inspirationItemsAtom = atom<readonly HbConfigListItem[]>([]);

export const inspirationItemsTotalAtom = atom(0);

export const inspirationItemsLoadedPageAtom = atom(0);

export const inspirationItemsHasMoreAtom = atom((get) => {
  const loadedPage = get(inspirationItemsLoadedPageAtom);
  const total = get(inspirationItemsTotalAtom);
  return loadedPage > 0 && loadedPage * HOME_INSPIRATION_PAGE_SIZE < total;
});

export const inspirationItemsLoadingAtom = atom(true);

/** 切换分类 tab 时的列表加载（不影响整块区域显隐） */
export const inspirationItemsCategoryLoadingAtom = atom(false);

export const inspirationItemsLoadingMoreAtom = atom(false);

export const inspirationItemsErrorAtom = atom<string | null>(null);

let homeInspirationAbortController: AbortController | null = null;
let homeInspirationHasLoadedOnce = false;
let homeInspirationLoadMoreInflight = false;
let currentLabelCode = "";

const filterInspirationItems = (
  list: HbConfigListItem[],
): readonly HbConfigListItem[] => list.filter((item) => item.fmtx?.trim());

const appendUniqueInspirationItems = (
  prev: readonly HbConfigListItem[],
  incoming: readonly HbConfigListItem[],
): readonly HbConfigListItem[] => {
  if (!incoming.length) {
    return prev;
  }
  const ids = new Set(prev.map((item) => item.id));
  const next = [...prev];
  for (const item of incoming) {
    if (!ids.has(item.id)) {
      ids.add(item.id);
      next.push(item);
    }
  }
  return next;
};

type FetchInspirationPageOptions = {
  labelCode: string;
  page: number;
  append: boolean;
  signal?: AbortSignal;
};

const fetchInspirationPage = async ({
  labelCode,
  page,
  append,
  signal,
}: FetchInspirationPageOptions): Promise<void> => {
  const data = await fetchHbConfigList(
    {
      label_code: labelCode,
      page,
      pageSize: HOME_INSPIRATION_PAGE_SIZE,
    },
    signal ? { signal } : undefined,
  );
  if (signal?.aborted) {
    return;
  }
  if (labelCode !== currentLabelCode) {
    return;
  }

  const items = filterInspirationItems(data.list);
  appJotaiStore.set(inspirationItemsTotalAtom, data.total);
  appJotaiStore.set(inspirationItemsLoadedPageAtom, page);
  appJotaiStore.set(
    inspirationItemsAtom,
    append ? (prev) => appendUniqueInspirationItems(prev, items) : items,
  );
};

/** 拉取灵感列表（`label_code` 为空表示「全部」，从第 1 页开始） */
export async function loadHomeInspirationItems(labelCode = ""): Promise<void> {
  homeInspirationAbortController?.abort();
  homeInspirationLoadMoreInflight = false;
  currentLabelCode = labelCode;

  const controller = new AbortController();
  homeInspirationAbortController = controller;

  const isInitialLoad = !homeInspirationHasLoadedOnce;
  if (isInitialLoad) {
    appJotaiStore.set(inspirationItemsLoadingAtom, true);
  } else {
    appJotaiStore.set(inspirationItemsCategoryLoadingAtom, true);
  }
  appJotaiStore.set(inspirationItemsErrorAtom, null);
  appJotaiStore.set(inspirationItemsLoadedPageAtom, 0);
  appJotaiStore.set(inspirationItemsTotalAtom, 0);

  try {
    await fetchInspirationPage({
      labelCode,
      page: 1,
      append: false,
      signal: controller.signal,
    });
    if (controller.signal.aborted) {
      return;
    }
    homeInspirationHasLoadedOnce = true;
  } catch (error) {
    if (isAbortError(error)) {
      return;
    }
    console.error("[hb/config/list]", error);
    appJotaiStore.set(inspirationItemsAtom, []);
    appJotaiStore.set(inspirationItemsTotalAtom, 0);
    appJotaiStore.set(inspirationItemsLoadedPageAtom, 0);
    appJotaiStore.set(
      inspirationItemsErrorAtom,
      formatV1RequestError(error, "灵感列表加载失败"),
    );
  } finally {
    if (!controller.signal.aborted) {
      if (isInitialLoad) {
        appJotaiStore.set(inspirationItemsLoadingAtom, false);
      } else {
        appJotaiStore.set(inspirationItemsCategoryLoadingAtom, false);
      }
    }
  }
}

/** 乐观更新卡片浏览量（点击上报成功后调用） */
export function incrementInspirationItemClickCount(configId: string): void {
  appJotaiStore.set(inspirationItemsAtom, (prev) =>
    prev.map((item) =>
      item.id === configId
        ? { ...item, click_count: (item.click_count ?? 0) + 1 }
        : item,
    ),
  );
}

/** 同步列表与详情弹窗内的收藏状态 */
export function setInspirationItemFavoriteState(
  configId: string,
  isFavorited: boolean,
): void {
  appJotaiStore.set(inspirationItemsAtom, (prev) =>
    prev.map((item) =>
      item.id === configId ? { ...item, is_favorited: isFavorited } : item,
    ),
  );
}

/** 切换灵感模版收藏状态（列表状态由调用方乐观更新） */
export async function toggleHomeInspirationFavorite(
  configId: string,
  isFavorited: boolean,
): Promise<void> {
  await postHbConfigFavorite({ hbConfigId: configId, isFavorited });
}

/** 上报灵感模版点击（失败静默，不阻塞详情弹窗） */
export async function reportHomeInspirationClick(
  configId: string,
): Promise<void> {
  try {
    await postHbConfigClick({ hb_config_id: configId });
    incrementInspirationItemClickCount(configId);
  } catch (error) {
    console.error("[hb/config/click]", error);
  }
}

/** 滚动加载下一页（沿用当前 `label_code`） */
export async function loadMoreHomeInspirationItems(): Promise<void> {
  if (
    homeInspirationLoadMoreInflight ||
    !appJotaiStore.get(inspirationItemsHasMoreAtom)
  ) {
    return;
  }

  const loadedPage = appJotaiStore.get(inspirationItemsLoadedPageAtom);
  if (loadedPage < 1) {
    return;
  }

  homeInspirationLoadMoreInflight = true;
  appJotaiStore.set(inspirationItemsLoadingMoreAtom, true);

  const labelCode = currentLabelCode;
  const nextPage = loadedPage + 1;

  try {
    await fetchInspirationPage({
      labelCode,
      page: nextPage,
      append: true,
    });
  } catch (error) {
    console.error("[hb/config/list load-more]", error);
  } finally {
    homeInspirationLoadMoreInflight = false;
    appJotaiStore.set(inspirationItemsLoadingMoreAtom, false);
  }
}
