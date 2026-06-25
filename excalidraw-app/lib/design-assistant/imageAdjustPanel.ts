import type { CSSProperties } from "react";

// ---------------------------------------------------------------------------
// 配置与滑块
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// 色温/色调滑轨与 CSS filter
// ---------------------------------------------------------------------------

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** 与调整面板色温滑轨渐变一致（左冷蓝 → 中性 → 右暖黄） */
export const IMAGE_ADJUST_TEMPERATURE_TRACK_GRADIENT =
  "linear-gradient(90deg, rgb(46, 182, 255) 15%, rgb(19, 76, 138) 40%, rgb(51, 51, 51) 50%, rgb(134, 105, 18) 60%, rgb(255, 204, 1) 85%)";

/** 与调整面板色调滑轨渐变一致（左品红 → 中性 → 右青绿） */
export const IMAGE_ADJUST_TINT_TRACK_GRADIENT =
  "linear-gradient(90deg, rgb(255, 76, 228) 15%, rgb(76, 16, 42) 40%, rgb(51, 51, 51) 50%, rgb(20, 81, 53) 60%, rgb(61, 177, 96) 85%)";

/** 挂到 `.image-adjust-panel` 根节点，供 SCSS 滑轨背景引用 */
export const IMAGE_ADJUST_COLOR_TRACK_CSS_VARS = {
  "--da-adjust-temperature-track": IMAGE_ADJUST_TEMPERATURE_TRACK_GRADIENT,
  "--da-adjust-tint-track": IMAGE_ADJUST_TINT_TRACK_GRADIENT,
} as const;

export function appendTemperatureCssFilterParts(
  parts: string[],
  temperature: number,
): void {
  if (Math.abs(temperature) < 0.5) {
    return;
  }
  const t = clamp(temperature / 100, -1, 1);

  if (t < 0) {
    const amount = -t;
    parts.push(`sepia(${(amount * 50).toFixed(1)}%)`);
    parts.push(`saturate(${(1 + amount * 1.2).toFixed(3)})`);
    parts.push(`hue-rotate(${(192 + amount * 16).toFixed(2)}deg)`);
    parts.push(`brightness(${(1 - amount * 0.12).toFixed(3)})`);
    parts.push(`contrast(${(1 + amount * 0.2).toFixed(3)})`);
    return;
  }

  const amount = t;
  parts.push(`sepia(${(amount * 78).toFixed(1)}%)`);
  parts.push(`saturate(${(1 + amount * 0.68).toFixed(3)})`);
  parts.push(`hue-rotate(${(-22 + amount * 32).toFixed(2)}deg)`);
  if (amount > 0.25) {
    parts.push(`contrast(${(1 + (amount - 0.25) * 0.12).toFixed(3)})`);
  }
}

export function appendTintCssFilterParts(parts: string[], tint: number): void {
  if (Math.abs(tint) < 0.5) {
    return;
  }
  const t = clamp(tint / 100, -1, 1);
  const amount = Math.abs(t);

  parts.push(`saturate(${(1 + amount * 0.75).toFixed(3)})`);
  if (t < 0) {
    parts.push(`hue-rotate(${(20 + amount * 46).toFixed(2)}deg)`);
    if (amount > 0.2) {
      parts.push(`contrast(${(1 + (amount - 0.2) * 0.16).toFixed(3)})`);
    }
    return;
  }
  parts.push(`hue-rotate(${(-14 - amount * 52).toFixed(2)}deg)`);
  if (amount > 0.2) {
    parts.push(`contrast(${(1 + (amount - 0.2) * 0.14).toFixed(3)})`);
  }
}

/** 滑块值是否均为默认（0），无需应用滤镜 */
export function isImageAdjustValuesDefault(values: ImageAdjustValues): boolean {
  const defaults = createDefaultImageAdjustValues();
  for (const key of Object.keys(defaults)) {
    if ((values[key] ?? 0) !== 0) {
      return false;
    }
  }
  return true;
}

/**
 * 将调整面板参数映射为 Canvas `context.filter`（CSS filter 语法）。
 * 为实时预览近似 Lightroom 效果，非像素级还原。
 */
export function imageAdjustValuesToCssFilter(
  values: ImageAdjustValues,
): string | null {
  if (isImageAdjustValuesDefault(values)) {
    return null;
  }

  const parts: string[] = [];

  const light = values.light ?? 0;
  const exposure = values.exposure ?? 0;
  const highlights = values.highlights ?? 0;
  const shadows = values.shadows ?? 0;
  const whites = values.whites ?? 0;
  const blacks = values.blacks ?? 0;

  const brightness =
    1 +
    (light + exposure) / 250 +
    (highlights - shadows) / 400 +
    (whites - blacks) / 500;
  if (Math.abs(brightness - 1) > 0.004) {
    parts.push(`brightness(${clamp(brightness, 0.25, 3).toFixed(3)})`);
  }

  const contrastVal = values.contrast ?? 0;
  const clarity = values.clarity ?? 0;
  const sharpen = values.sharpen ?? 0;
  const contrast = 1 + contrastVal / 100 + clarity / 250 + sharpen / 300;
  if (Math.abs(contrast - 1) > 0.004) {
    parts.push(`contrast(${clamp(contrast, 0.25, 3).toFixed(3)})`);
  }

  const vibrance = values.vibrance ?? 0;
  const saturation = values.saturation ?? 0;
  const saturate = 1 + (saturation + vibrance * 0.65) / 100;
  if (Math.abs(saturate - 1) > 0.004) {
    parts.push(`saturate(${clamp(saturate, 0, 3).toFixed(3)})`);
  }

  appendTemperatureCssFilterParts(parts, values.temperature ?? 0);
  appendTintCssFilterParts(parts, values.tint ?? 0);

  const grain = values.grain ?? 0;
  if (grain > 0) {
    parts.push(`contrast(${clamp(1 + grain / 400, 1, 1.15).toFixed(3)})`);
  }

  const softLight = values.softLight ?? 0;
  const glow = values.glow ?? 0;
  const glowBoost = 1 + (softLight + glow) / 500;
  if (glowBoost > 1.004) {
    parts.push(`brightness(${clamp(glowBoost, 1, 1.2).toFixed(3)})`);
  }

  const vignette = values.vignette ?? 0;
  if (vignette < -0.5) {
    parts.push(`brightness(${clamp(1 + vignette / 400, 0.7, 1).toFixed(3)})`);
  } else if (vignette > 0.5) {
    parts.push(`contrast(${clamp(1 + vignette / 500, 1, 1.12).toFixed(3)})`);
  }

  return parts.length > 0 ? parts.join(" ") : null;
}

// ---------------------------------------------------------------------------
// 面板布局与画布叠放
// ---------------------------------------------------------------------------

/**
 * 设计助手画布 Portal 叠放（与 `packages/excalidraw/css/styles.scss` 中 `:root` 变量一致）。
 * 调整预览挂在编辑器容器内、低于 interactive 画布；其余多为 body Portal。
 */
export const designAssistantCanvasStacking = {
  imageAdjustPreview:
    "var(--zIndex-design-assistant-canvas-image-adjust-preview)",
  expandPreview: "var(--zIndex-design-assistant-canvas-expand-preview)",
  processingMask: "var(--zIndex-design-assistant-canvas-processing-mask)",
  labelsChrome: "var(--zIndex-design-assistant-canvas-labels-chrome)",
  floatingPanel: "var(--zIndex-design-assistant-canvas-floating-panel)",
  toolbarHoverFlyout: "var(--zIndex-toolbar-hover-flyout)",
} as const;

/** @deprecated 使用 {@link designAssistantCanvasStacking.floatingPanel} */
export const IMAGE_ADJUST_PANEL_Z_INDEX =
  designAssistantCanvasStacking.floatingPanel;

export const IMAGE_ADJUST_PANEL_GAP_PX = 12;
export const IMAGE_ADJUST_PANEL_WIDTH_PX = 260;
export const IMAGE_ADJUST_PANEL_HEIGHT_PX = 400;
/** 挂 body 的 Tooltip 须高于调整面板（--zIndex-design-assistant-canvas-floating-panel） */
export const IMAGE_ADJUST_PANEL_TOOLTIP_Z_INDEX = "var(--zIndex-popup)";

export type ImageAdjustPanelAnchorLayout = {
  imageMaskLeft: number;
  imageMaskTop: number;
  imageMaskWidth: number;
  imageMaskHeight: number;
};

export function computeImageAdjustPanelFixedStyle(
  anchor: ImageAdjustPanelAnchorLayout,
): CSSProperties {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const panelWidth = Math.min(IMAGE_ADJUST_PANEL_WIDTH_PX, vw - 24);
  const leftRaw =
    anchor.imageMaskLeft + anchor.imageMaskWidth + IMAGE_ADJUST_PANEL_GAP_PX;
  const left = Math.min(Math.max(8, leftRaw), Math.max(8, vw - panelWidth - 8));
  const heightCap = Math.min(IMAGE_ADJUST_PANEL_HEIGHT_PX, vh - 24);
  const top = Math.max(8, Math.min(anchor.imageMaskTop, vh - heightCap - 8));
  const panelHeight = Math.min(IMAGE_ADJUST_PANEL_HEIGHT_PX, vh - top - 16);

  return {
    position: "fixed",
    left,
    top,
    width: panelWidth,
    height: panelHeight,
    zIndex: designAssistantCanvasStacking.floatingPanel,
  };
}

export function getDesignAssistantImageAdjustPortalHost(): HTMLElement {
  const hostClass = "design-assistant-image-adjust-overlays-host";
  const container = document.querySelector<HTMLElement>(
    ".excalidraw.excalidraw-container",
  );
  const interactive = container?.querySelector<HTMLCanvasElement>(
    "canvas.excalidraw__canvas.interactive",
  );

  if (container && interactive) {
    let host = container.querySelector<HTMLElement>(`.${hostClass}`);
    if (!host) {
      host = document.createElement("div");
      host.className = hostClass;
      container.insertBefore(host, interactive);
    }
    return host;
  }

  return document.body;
}
