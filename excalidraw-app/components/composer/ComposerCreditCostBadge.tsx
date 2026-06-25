import clsx from "clsx";
import React from "react";

import { CanvasImageLabelCreditBoltIcon } from "../icons";

import "./ComposerCreditCostBadge.scss";

export type ComposerCreditCostBadgeProps = {
  cost: number;
  className?: string;
};

/** 积分消耗徽章：闪电 + 积分数（composer 发送钮 / kjgn 操作钮共用） */
export const ComposerCreditCostBadge: React.FC<ComposerCreditCostBadgeProps> = ({
  cost,
  className,
}) => (
  <span className={clsx("composer-credit-cost", className)}>
    <CanvasImageLabelCreditBoltIcon className="composer-credit-cost__icon" />
    <span className="composer-credit-cost__value" aria-hidden>
      {cost}
    </span>
  </span>
);
