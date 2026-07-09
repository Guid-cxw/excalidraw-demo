import {
  computeComposerGenerationCreditCost,
  COMPOSER_MODEL_TITLE,
} from "./creditDisplayCosts";

describe("creditDisplayCosts", () => {
  it("按最新 Seedance-2.0 4K 价格表计算展示积分", () => {
    expect(
      computeComposerGenerationCreditCost({
        mediaType: "video",
        model: COMPOSER_MODEL_TITLE.SEEDANCE_20,
        resolution: "4k",
        time: 4,
        quality: "medium",
      }),
    ).toBe(3033);
  });

  it("按最新 Seedance-2.0 1080P 价格表计算展示积分", () => {
    expect(
      computeComposerGenerationCreditCost({
        mediaType: "video",
        model: COMPOSER_MODEL_TITLE.SEEDANCE_20,
        resolution: "1080p",
        time: 5,
        quality: "medium",
      }),
    ).toBe(1860);
  });

  it("按最新 seedance-2.0-fast 价格表计算展示积分", () => {
    expect(
      computeComposerGenerationCreditCost({
        mediaType: "video",
        model: COMPOSER_MODEL_TITLE.SEEDANCE_20_FAST,
        resolution: "720p",
        time: 10,
        quality: "medium",
      }),
    ).toBe(1199);
  });

  it("按最新 seedance-2.0-mini 价格表计算展示积分", () => {
    expect(
      computeComposerGenerationCreditCost({
        mediaType: "video",
        model: COMPOSER_MODEL_TITLE.SEEDANCE_20_MINI,
        resolution: "720p",
        time: 15,
        quality: "medium",
      }),
    ).toBe(1119);
  });
});
