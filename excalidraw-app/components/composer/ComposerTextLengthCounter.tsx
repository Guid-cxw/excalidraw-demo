import clsx from "clsx";
import React from "react";

import { COMPOSER_MAX_TEXT_LENGTH } from "../../lib";

import "./ComposerTextLengthCounter.scss";

export type ComposerTextLengthCounterProps = {
  length: number;
  maxLength?: number;
  className?: string;
};

/** 输入区纯文字字数（附件 / MD 胶囊不计入），对齐 textarea maxlength 展示 */
export const ComposerTextLengthCounter: React.FC<
  ComposerTextLengthCounterProps
> = ({ length, maxLength = COMPOSER_MAX_TEXT_LENGTH, className }) => (
  <div
    className={clsx(
      "composer-text-length-counter",
      length >= maxLength && "composer-text-length-counter--at-limit",
      className,
    )}
    aria-live="polite"
    aria-atomic="true"
    aria-label={`已输入 ${length} 字，最多 ${maxLength} 字`}
  >
    <span className="composer-text-length-counter__value" aria-hidden>
      {length}/{maxLength}
    </span>
  </div>
);
