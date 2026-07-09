import React from "react";

/** 画布 MD 块左上角标签行图标 */
export const CanvasMdLabelGlyphIcon: React.FC = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width="11"
    height="11"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 6h16M4 12h10M4 18h14" />
  </svg>
);

/** 画布 MD 文本工具栏按钮 */
export const CanvasMdTextIcon: React.FC = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width="1em"
    height="1em"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 6h16M4 12h10M4 18h14" />
    <text
      x="15"
      y="17"
      fill="currentColor"
      stroke="none"
      fontSize="7"
      fontWeight="700"
      fontFamily="system-ui, sans-serif"
    >
      MD
    </text>
  </svg>
);

/** 画布 MD 工具栏：镜头拆分 */
export const CanvasMdShotSplitIcon: React.FC<{
  className?: string;
}> = ({ className }) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
    <path d="M12 5v14M7.5 9h1M7.5 12h1M7.5 15h1M15.5 9h1M15.5 12h1M15.5 15h1" />
  </svg>
);
