import type { HbUserBillingInfoItem } from "../../api/v1";

export type CreditsDetailFilter = "all" | "earned" | "spent";
export type CreditsDetailChangeKind = "earned" | "spent";
export type CreditsDetailResultStatus = "success" | "failed" | "unknown";

export type CreditsDetailRecord = {
  id: string;
  detail: string;
  changeKind: CreditsDetailChangeKind;
  resultStatus: CreditsDetailResultStatus;
  /** 展示用时间，如 2026-06-04 08:35:19 */
  occurredAt: string;
  /** 正数为获取，负数为消耗 */
  delta: number;
};

export const CREDITS_DETAIL_PAGE_SIZE = 15;
export const CREDITS_DETAIL_EMPTY_MESSAGE = "暂无数据";

export const CREDITS_DETAIL_FILTER_OPTIONS: {
  value: CreditsDetailFilter;
  label: string;
}[] = [
  { value: "all", label: "全部" },
  { value: "earned", label: "已获取" },
  { value: "spent", label: "已消耗" },
];

export const formatCreditsDetailDelta = (delta: number): string => {
  if (delta > 0) {
    return `+${delta}`;
  }
  if (delta < 0) {
    return String(delta);
  }
  return "0";
};

export const getCreditsDetailChangeKindLabel = (
  changeKind: CreditsDetailRecord["changeKind"],
): string => (changeKind === "earned" ? "已获取" : "已消耗");

export const getCreditsDetailResultStatusLabel = (
  status: CreditsDetailResultStatus,
): string => {
  if (status === "success") {
    return "成功";
  }
  if (status === "failed") {
    return "失败";
  }
  return "未知";
};

/** 筛选值转为接口 `change_type`：全部 `null`，已获取 `1`，已消耗 `2` */
export const creditsDetailFilterToChangeType = (
  filter: CreditsDetailFilter,
): number | null => {
  if (filter === "earned") {
    return 1;
  }
  if (filter === "spent") {
    return 2;
  }
  return null;
};

export const getCreditsDetailFilterLabel = (
  filter: CreditsDetailFilter,
): string =>
  CREDITS_DETAIL_FILTER_OPTIONS.find((option) => option.value === filter)
    ?.label ?? "全部";

export const shouldShowCreditsDetailEndFooter = (options: {
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  recordsCount: number;
}): boolean =>
  !options.loading &&
  !options.loadingMore &&
  !options.hasMore &&
  options.recordsCount > 0;

export const appendUniqueCreditsDetailRecords = (
  prev: CreditsDetailRecord[],
  incoming: CreditsDetailRecord[],
): CreditsDetailRecord[] => {
  if (!incoming.length) {
    return prev;
  }
  const ids = new Set(prev.map((record) => record.id));
  const next = [...prev];
  for (const record of incoming) {
    if (!ids.has(record.id)) {
      ids.add(record.id);
      next.push(record);
    }
  }
  return next;
};

const resolveHbUserBillingInfoChangeKind = (
  item: HbUserBillingInfoItem,
): CreditsDetailRecord["changeKind"] => {
  if (item.changeType === 2 || item.changeTypeName === "消耗") {
    return "spent";
  }
  if (item.changeType === 1 || item.changeTypeName === "获取") {
    return "earned";
  }
  return item.changeAmount < 0 ? "spent" : "earned";
};

const resolveHbUserBillingInfoResultStatus = (
  item: HbUserBillingInfoItem,
): CreditsDetailResultStatus => {
  if (item.status === 1) {
    return "success";
  }
  if (item.status === 0) {
    return "failed";
  }
  return "unknown";
};

/** 将接口 `billing-info/list` 单条映射为弹窗展示记录 */
export const mapHbUserBillingInfoItemToCreditsDetailRecord = (
  item: HbUserBillingInfoItem,
): CreditsDetailRecord => {
  const changeKind = resolveHbUserBillingInfoChangeKind(item);
  const points = Math.abs(item.changeAmountPoints);
  return {
    id: item.id,
    detail: item.text.trim() || item.changeTypeName,
    changeKind,
    resultStatus: resolveHbUserBillingInfoResultStatus(item),
    occurredAt: item.createTime,
    delta: changeKind === "spent" ? -points : points,
  };
};

export const mapHbUserBillingInfoListToCreditsDetailRecords = (
  items: HbUserBillingInfoItem[],
): CreditsDetailRecord[] =>
  items.map(mapHbUserBillingInfoItemToCreditsDetailRecord);
