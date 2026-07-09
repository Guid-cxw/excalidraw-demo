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

/**
 * 色温 bipolar（-100 冷蓝端 … 0 … +100 暖黄端）→ CSS filter 链。
 * 与 {@link IMAGE_ADJUST_TEMPERATURE_TRACK_GRADIENT} 方向一致，供画布/导出预览。
 */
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
    /*
     * 冷蓝端（滑轨左：rgb(46,182,255) → rgb(19,76,138)）：
     * 须 sepia 打底再 hue-rotate 到 ~195–210° 才呈蓝青，负向 hue-rotate 只会偏绿/品红。
     */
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

/**
 * 色调 bipolar（-100 品红端 … 0 … +100 青绿端）→ CSS filter 链。
 * 与 {@link IMAGE_ADJUST_TINT_TRACK_GRADIENT} 方向一致。
 */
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
