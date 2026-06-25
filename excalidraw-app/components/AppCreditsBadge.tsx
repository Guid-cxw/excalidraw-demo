import clsx from "clsx";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  APP_V1_USER_BALANCE_CHANGED_EVENT,
  readAppV1UserCreditsBalance,
} from "../lib/app/appUser";
import { HomeUserCenterPopover } from "../pages/home-entry/components/HomeUserCenterPopover";

import { AppUserBalanceDisplay } from "./AppUserBalanceDisplay";
import { CanvasCreditsAssistantAvatar, CanvasCreditsStarIcon } from "./icons";

import "./AppCreditsBadge.scss";

export type AppCreditsBadgeProps = {
  className?: string;
  style?: React.CSSProperties;
  popoverPlacement?: "sidebar" | "below";
  /** 是否展示星标与积分数字；未登录首页仅保留头像入口 */
  showCreditsInfo?: boolean;
  /** 若返回 false，则不打开个人中心（如未登录时改弹登录框） */
  onAvatarClick?: () => boolean | void;
};

export const AppCreditsBadge = forwardRef<HTMLDivElement, AppCreditsBadgeProps>(
  function AppCreditsBadge(
    {
      className,
      style,
      popoverPlacement = "below",
      showCreditsInfo = true,
      onAvatarClick,
    },
    ref,
  ) {
    const badgeRef = useRef<HTMLDivElement>(null);
    const userPanelRef = useRef<HTMLDivElement>(null);
    const [balance, setBalance] = useState(() => readAppV1UserCreditsBalance());
    const [userCenterOpen, setUserCenterOpen] = useState(false);

    useEffect(() => {
      const refresh = () => {
        setBalance(readAppV1UserCreditsBalance());
      };
      window.addEventListener(APP_V1_USER_BALANCE_CHANGED_EVENT, refresh);
      return () => {
        window.removeEventListener(APP_V1_USER_BALANCE_CHANGED_EVENT, refresh);
      };
    }, []);

    const onUserCenterClick = useCallback(() => {
      if (onAvatarClick) {
        const shouldOpen = onAvatarClick();
        if (shouldOpen === false) {
          return;
        }
      }
      setUserCenterOpen((value) => !value);
    }, [onAvatarClick]);

    const closeUserCenter = useCallback(() => {
      setUserCenterOpen(false);
    }, []);

    const setBadgeRef = useCallback(
      (node: HTMLDivElement | null) => {
        badgeRef.current = node;
        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref],
    );

    return (
      <div
        ref={setBadgeRef}
        className={clsx(
          "app-credits-badge",
          !showCreditsInfo && "app-credits-badge--avatar-only",
          className,
        )}
        style={style}
      >
        {showCreditsInfo ? (
          <>
            <span className="app-credits-badge__star" aria-hidden>
              <CanvasCreditsStarIcon />
            </span>
            <AppUserBalanceDisplay
              className="app-credits-badge__value"
              balance={balance}
              mode="points-only"
              variant="compact"
            />
          </>
        ) : null}
        <div className="app-credits-badge__user-anchor">
          <button
            type="button"
            className="app-credits-badge__avatar-btn"
            aria-label="个人中心"
            aria-expanded={userCenterOpen}
            aria-haspopup="dialog"
            onClick={onUserCenterClick}
          >
            <span className="app-credits-badge__avatar" aria-hidden>
              <CanvasCreditsAssistantAvatar className="app-credits-badge__avatar-img" />
            </span>
          </button>
        </div>
        <HomeUserCenterPopover
          open={userCenterOpen}
          anchorRef={badgeRef}
          panelRef={userPanelRef}
          onClose={closeUserCenter}
          placement={popoverPlacement}
        />
      </div>
    );
  },
);
