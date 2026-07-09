import {
  createDefaultImageAdjustValues,
  type ImageAdjustValues,
} from "./imageAdjustPanelConfig";
import {
  appendTemperatureCssFilterParts,
  appendTintCssFilterParts,
} from "./imageAdjustPanelColorTracks";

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

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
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
  const contrast =
    1 + contrastVal / 100 + clarity / 250 + sharpen / 300;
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
