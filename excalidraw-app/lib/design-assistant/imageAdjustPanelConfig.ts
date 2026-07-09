export type ImageAdjustTab = "light" | "color" | "details" | "effects";

export type ImageAdjustSliderRange = "bipolar" | "unipolar";

export type ImageAdjustSliderTrack = "default" | "temperature" | "tint";

export type ImageAdjustSliderDef = {
  key: string;
  label: string;
  range: ImageAdjustSliderRange;
  track?: ImageAdjustSliderTrack;
};

export const IMAGE_ADJUST_TABS: readonly {
  id: ImageAdjustTab;
  label: string;
}[] = [
  { id: "light", label: "光线" },
  { id: "color", label: "颜色" },
  { id: "details", label: "细节" },
  { id: "effects", label: "效果" },
] as const;

export const IMAGE_ADJUST_PANEL_SLIDERS: Record<
  ImageAdjustTab,
  readonly ImageAdjustSliderDef[]
> = {
  light: [
    { key: "light", label: "光线", range: "bipolar" },
    { key: "exposure", label: "曝光", range: "bipolar" },
    { key: "contrast", label: "对比度", range: "bipolar" },
    { key: "highlights", label: "高光", range: "bipolar" },
    { key: "shadows", label: "阴影", range: "bipolar" },
    { key: "whites", label: "白色", range: "bipolar" },
    { key: "blacks", label: "黑色", range: "bipolar" },
  ],
  color: [
    { key: "vibrance", label: "自然饱和度", range: "bipolar" },
    { key: "saturation", label: "饱和度", range: "bipolar" },
    {
      key: "temperature",
      label: "色温",
      range: "bipolar",
      track: "temperature",
    },
    { key: "tint", label: "色调", range: "bipolar", track: "tint" },
  ],
  details: [
    { key: "sharpen", label: "锐化", range: "unipolar" },
    { key: "clarity", label: "清晰度", range: "unipolar" },
    { key: "grain", label: "颗粒", range: "unipolar" },
  ],
  effects: [
    { key: "vignette", label: "晕影", range: "bipolar" },
    { key: "softLight", label: "柔光", range: "unipolar" },
    { key: "glow", label: "辉光", range: "unipolar" },
  ],
};

export type ImageAdjustValues = Record<string, number>;

export function createDefaultImageAdjustValues(): ImageAdjustValues {
  const values: ImageAdjustValues = {};
  for (const tab of IMAGE_ADJUST_TABS) {
    for (const slider of IMAGE_ADJUST_PANEL_SLIDERS[tab.id]) {
      values[slider.key] = 0;
    }
  }
  return values;
}

export function getImageAdjustSliderBounds(range: ImageAdjustSliderRange): {
  min: number;
  max: number;
} {
  return range === "bipolar" ? { min: -100, max: 100 } : { min: 0, max: 100 };
}

/** 滑块激活段：双极从 0 向两侧，单极从 0 向 thumb（百分比） */
export function computeSliderTrackFill(
  value: number,
  min: number,
  max: number,
): { leftPercent: number; widthPercent: number } {
  const span = max - min;
  if (span <= 0) {
    return { leftPercent: 0, widthPercent: 0 };
  }
  const thumbPct = ((value - min) / span) * 100;
  if (min < 0) {
    const centerPct = (-min / span) * 100;
    return {
      leftPercent: Math.min(thumbPct, centerPct),
      widthPercent: Math.abs(thumbPct - centerPct),
    };
  }
  return { leftPercent: 0, widthPercent: thumbPct };
}
