import clsx from "clsx";
import React from "react";

import {
  resolveAppV1UserBalanceDisplayParts,
  type AppV1UserBalanceSnapshot,
} from "../lib/app/appUser";

import "./AppUserBalanceDisplay.scss";

export const AppUserBalanceDisplay: React.FC<{
  balance: AppV1UserBalanceSnapshot | null | undefined;
  /** 画布徽章等场景仅展示积分数值；个人中心等仍用完整 `积分/¥` 格式 */
  mode?: "full" | "points-only";
  variant?: "default" | "compact";
  className?: string;
}> = ({ balance, mode = "full", variant = "default", className }) => {
  const { points, amount } = resolveAppV1UserBalanceDisplayParts(balance);
  const isEmpty = points === null && amount === null;

  if (mode === "points-only") {
    return (
      <span
        className={clsx(
          "app-user-balance",
          variant === "compact" && "app-user-balance--compact",
          "app-user-balance--points-only",
          isEmpty && "app-user-balance--placeholder",
          className,
        )}
      >
        <span className="app-user-balance__num">{points ?? "--"}</span>
      </span>
    );
  }

  return (
    <span
      className={clsx(
        "app-user-balance",
        variant === "compact" && "app-user-balance--compact",
        isEmpty && "app-user-balance--placeholder",
        className,
      )}
    >
      <span className="app-user-balance__segment app-user-balance__points">
        <span className="app-user-balance__num">{points ?? "--"}</span>
        <span className="app-user-balance__unit">积分</span>
      </span>
      <span className="app-user-balance__sep" aria-hidden>
        /
      </span>
      <span className="app-user-balance__segment app-user-balance__amount">
        <span className="app-user-balance__currency" aria-hidden>
          ¥
        </span>
        <span className="app-user-balance__num">{amount ?? "--"}</span>
      </span>
    </span>
  );
};
