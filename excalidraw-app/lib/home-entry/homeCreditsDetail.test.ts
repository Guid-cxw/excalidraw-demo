import {
  mapHbUserBillingInfoItemToCreditsDetailRecord,
  type CreditsDetailRecord,
} from "./homeCreditsDetail";

import type { HbUserBillingInfoItem } from "../../api/v1";

const buildBillingInfoItem = (
  overrides: Partial<HbUserBillingInfoItem> = {},
): HbUserBillingInfoItem => ({
  id: "billing-1",
  text: "积分变更",
  changeType: 1,
  changeTypeName: "获取",
  status: 1,
  changeAmount: 8,
  changeAmountPoints: 8,
  createTime: "2026-07-08 10:00:00",
  ...overrides,
});

describe("mapHbUserBillingInfoItemToCreditsDetailRecord", () => {
  it("maps success status and earned delta", () => {
    const record = mapHbUserBillingInfoItemToCreditsDetailRecord(
      buildBillingInfoItem(),
    );

    expect(record).toMatchObject<Partial<CreditsDetailRecord>>({
      changeKind: "earned",
      resultStatus: "success",
      delta: 8,
    });
  });

  it("maps failed status and spent delta", () => {
    const record = mapHbUserBillingInfoItemToCreditsDetailRecord(
      buildBillingInfoItem({
        changeType: 2,
        changeTypeName: "消耗",
        status: 0,
        changeAmount: -5,
        changeAmountPoints: -5,
      }),
    );

    expect(record).toMatchObject<Partial<CreditsDetailRecord>>({
      changeKind: "spent",
      resultStatus: "failed",
      delta: -5,
    });
  });

  it("keeps unknown when backend status is absent", () => {
    const record = mapHbUserBillingInfoItemToCreditsDetailRecord(
      buildBillingInfoItem({
        status: null,
      }),
    );

    expect(record.resultStatus).toBe("unknown");
  });
});
