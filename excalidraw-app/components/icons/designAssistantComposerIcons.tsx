import React from "react";

import { aspectShapeStroke, iconStroke } from "./iconStroke";

export const PaperclipIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <path
      d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"
      {...iconStroke}
    />
  </svg>
);

export const SkillBookIcon = () => (
  <svg width={20} height={20} viewBox="0 0 1097 1024" aria-hidden>
    <path
      d="M223.890286 540.525714A438.857143 438.857143 0 0 0 531.017143 232.009143l0.512-1.828572 0.512 1.828572a438.857143 438.857143 0 0 0 307.053714 308.516571 438.857143 438.857143 0 0 0-307.053714 308.443429l-0.512 1.828571-0.512-1.828571A438.857143 438.857143 0 0 0 223.890286 540.525714z"
      fill="#FFFFFF"
    />
    <path
      d="M531.456 62.171429l42.422857 156.525714 0.438857 1.901714a394.971429 394.971429 0 0 0 276.406857 277.577143l153.526858 42.349714-153.6 42.276572a394.971429 394.971429 0 0 0-276.333715 277.650285l-0.512 1.828572-42.349714 156.525714-42.349714-156.525714-0.512-1.828572a394.971429 394.971429 0 0 0-276.333715-277.650285l-153.6-42.276572 153.6-42.349714A394.971429 394.971429 0 0 0 488.594286 220.598857l0.512-1.901714 42.422857-156.525714z m0 285.622857l-4.096 7.606857a483.108571 483.108571 0 0 1-180.150857 180.955428l-7.533714 4.096 7.533714 4.242286A483.108571 483.108571 0 0 1 527.36 725.577143l4.096 7.460571 4.096-7.460571a483.108571 483.108571 0 0 1 180.150857-180.955429l7.606857-4.242285-7.606857-4.096a483.108571 483.108571 0 0 1-180.150857-180.955429l-4.096-7.606857z"
      fill="currentColor"
    />
    <path
      d="M715.849143 280.649143a146.285714 146.285714 0 0 0 102.326857-102.838857l0.146286-0.585143 0.219428 0.585143a146.285714 146.285714 0 0 0 102.326857 102.838857 146.285714 146.285714 0 0 0-102.4 102.838857l-0.146285 0.585143-0.146286-0.585143a146.285714 146.285714 0 0 0-102.4-102.838857z"
      fill="currentColor"
    />
  </svg>
);

/** 清晰度 / 分辨率（阶梯条示意） */
export const ResolutionToolIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <path d="M6 18V10M12 18V6M18 18V4" {...iconStroke} />
  </svg>
);

/** 视频时长（时钟示意） */
export const DurationToolIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <circle cx={12} cy={13} r={8} {...iconStroke} />
    <path d="M12 9v4.25l2.75 1.75" {...iconStroke} />
    <path d="M10 3h4" {...iconStroke} strokeWidth={2} />
  </svg>
);

/** 生成参数总入口（滑杆示意） */
export const GenerationConfigToolIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      fill="currentColor"
      d="M14.443 13.086a4 4 0 0 1 3.898 3.1h3.509a.4.4 0 0 1 .4.4v1a.4.4 0 0 1-.4.4h-3.51a4 4 0 0 1-7.793 0H2.15a.4.4 0 0 1-.4-.4v-1c0-.222.18-.4.4-.4h8.396a4 4 0 0 1 3.897-3.1m0 1.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4M9.71 2.953a4 4 0 0 1 3.896 3.1h8.245a.4.4 0 0 1 .4.4v1a.4.4 0 0 1-.4.4h-8.245a4 4 0 0 1-7.793 0H2.15a.4.4 0 0 1-.4-.4v-1c0-.221.18-.4.4-.4h3.662a4 4 0 0 1 3.897-3.1m0 1.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4"
    />
  </svg>
);

/** 模型偏好（画布输入栏工具按钮固定图标） */
export const ModelPreferenceToolIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      fill="currentColor"
      d="M10.8 1.307a2.33 2.33 0 0 1 2.4 0l7.67 4.602A2.33 2.33 0 0 1 22 7.907v8.361a2.33 2.33 0 0 1-1.13 1.998l-7.67 4.602-.141.078a2.33 2.33 0 0 1-2.258-.078l-7.67-4.602A2.33 2.33 0 0 1 2 16.268V7.907a2.33 2.33 0 0 1 1.003-1.915l.128-.083zm-7 14.961a.53.53 0 0 0 .258.454l7.06 4.235V13.15L3.8 8.925zm9.118-3.136v7.805l7.024-4.215a.53.53 0 0 0 .258-.454v-7.34zM12.273 2.85a.53.53 0 0 0-.546 0L4.444 7.22l7.558 4.364 7.556-4.363z"
    />
  </svg>
);

/** 画幅 / 比例（取景框示意） */
export const AspectRatioToolIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <path
      d="M4 9V7a2 2 0 012-2h2M15 5h2a2 2 0 012 2v2M19 15v2a2 2 0 01-2 2h-2M9 19H7a2 2 0 01-2-2v-2"
      {...iconStroke}
    />
    <rect x={8} y={8} width={8} height={8} rx={1.25} {...iconStroke} />
  </svg>
);

/** 画幅选项内示意比例（默认与 `.design-assistant__aspect-shape` 样式配合） */
export function AspectRatioShapeIcon({
  ratioValue,
  svgClassName = "design-assistant__aspect-shape",
}: {
  ratioValue: string;
  /** 画布标签等场景可传入本地类名以控制尺寸，无需依赖设计助手弹窗样式表 */
  svgClassName?: string;
}) {
  switch (ratioValue) {
    case "auto":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="4"
            y="4"
            width="24"
            height="12"
            rx="2"
            {...aspectShapeStroke}
            strokeDasharray="3 2"
          />
        </svg>
      );
    case "2:3":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="11"
            y="2"
            width="10"
            height="16"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "3:2":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="5"
            y="5"
            width="22"
            height="10"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "1:1":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="9"
            y="3"
            width="14"
            height="14"
            rx="1.5"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "4:5":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="11.5"
            y="3"
            width="9"
            height="14"
            rx="1.15"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "5:4":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="6"
            y="6"
            width="20"
            height="8"
            rx="1.15"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "4:3":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="5"
            y="5"
            width="22"
            height="10"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "3:4":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="10"
            y="2"
            width="12"
            height="16"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "16:9":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="2"
            y="6"
            width="28"
            height="8"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "9:16":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="12"
            y="1"
            width="8"
            height="18"
            rx="1.25"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "9:21":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="12"
            y="0"
            width="8"
            height="20"
            rx="1"
            {...aspectShapeStroke}
          />
        </svg>
      );
    case "21:9":
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="1"
            y="7"
            width="30"
            height="6"
            rx="1"
            {...aspectShapeStroke}
          />
        </svg>
      );
    default:
      return (
        <svg className={svgClassName} viewBox="0 0 32 20" aria-hidden>
          <rect
            x="6"
            y="4"
            width="20"
            height="12"
            rx="1.5"
            {...aspectShapeStroke}
          />
        </svg>
      );
  }
}

export const SendIcon = () => (
  <svg width={18} height={18} viewBox="0 0 24 24" aria-hidden>
    <path d="M12 19V5M5 12l7-7 7 7" {...iconStroke} strokeWidth={2} />
  </svg>
);

/** 生成结果图：对话框内 hover 下载（面性托盘 + 箭头） */
export const DownloadImageIcon = () => (
  <svg width={20} height={20} fill="none" viewBox="0 0 20 21" aria-hidden>
    <path
      fill="currentColor"
      d="M2.679 13.177c.315 0 .57.256.571.571v2.763a.917.917 0 0 0 .917.916h11.666a.917.917 0 0 0 .917-.916v-2.763c0-.315.256-.571.571-.571h.358c.315 0 .57.256.571.571v2.763a2.42 2.42 0 0 1-2.417 2.417H4.167A2.42 2.42 0 0 1 1.75 16.51v-2.763c0-.315.256-.571.571-.571zm7.5-10.833c.315 0 .571.255.571.571v9.284l2.482-2.482a.57.57 0 0 1 .808 0l.253.253a.57.57 0 0 1 0 .808l-3.763 3.763a.75.75 0 0 1-1.06 0l-3.763-3.763a.57.57 0 0 1 0-.808l.253-.253a.57.57 0 0 1 .808 0l2.482 2.482V2.915c0-.316.256-.571.571-.571z"
    />
  </svg>
);
