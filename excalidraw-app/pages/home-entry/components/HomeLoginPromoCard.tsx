import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import {
  APP_USER_SESSION_CHANGED_EVENT,
  isAppUserLoggedIn,
  markHomeLoginPromoDismissedThisLoad,
  requestOpenHomeLoginDialog,
  wasHomeLoginPromoDismissedThisLoad,
} from "../../../lib";

const PROMO_BENEFITS = [
  "抢先解锁 Seedance 2.0 & QinHui-image2!",
  "顶尖最新图片/视频模型随心用",
  "永久云存储空间 3GB",
  "创作全流程打通，从想法到成片，一步到位",
  "海量会员模型免费试用",
] as const;

const isPromoEligible = (): boolean =>
  !isAppUserLoggedIn() && !wasHomeLoginPromoDismissedThisLoad();

export const HomeLoginPromoCard: React.FC = () => {
  const [visible, setVisible] = useState(isPromoEligible);

  useEffect(() => {
    const onSessionChanged = () => {
      if (isAppUserLoggedIn()) {
        setVisible(false);
      }
    };

    window.addEventListener(APP_USER_SESSION_CHANGED_EVENT, onSessionChanged);
    return () => {
      window.removeEventListener(
        APP_USER_SESSION_CHANGED_EVENT,
        onSessionChanged,
      );
    };
  }, []);

  const dismissPromo = useCallback(() => {
    markHomeLoginPromoDismissedThisLoad();
    setVisible(false);
  }, []);

  const onLoginClick = useCallback(() => {
    dismissPromo();
    requestOpenHomeLoginDialog();
  }, [dismissPromo]);

  if (!visible) {
    return null;
  }

  return createPortal(
    <div className="home-entry-login-promo-root" role="presentation">
      <button
        type="button"
        className="home-entry-login-promo__backdrop"
        aria-label="关闭"
        onClick={dismissPromo}
      />
      <aside
        className="home-entry-login-promo"
        role="dialog"
        aria-modal="true"
        aria-label="登录领积分"
      >
        <div className="home-entry-login-promo__header">
          <button
            type="button"
            className="home-entry-login-promo__close"
            aria-label="关闭"
            onClick={dismissPromo}
          >
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              aria-hidden
            >
              <path
                d="M1.5 1.5l7 7M8.5 1.5l-7 7"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
          </button>

          <div className="home-entry-login-promo__header-copy">
            <h2 className="home-entry-login-promo__title">
              限时特惠，多充多送！
            </h2>
            <p className="home-entry-login-promo__subtitle">
              开启您的AI创作之旅
            </p>
          </div>

          <div className="home-entry-login-promo__bonus" aria-hidden>
            <span className="home-entry-login-promo__bonus-card">积分</span>
            <span className="home-entry-login-promo__bonus-value">+20</span>
          </div>
        </div>

        <ul className="home-entry-login-promo__benefits">
          {PROMO_BENEFITS.map((benefit) => (
            <li key={benefit}>{benefit}</li>
          ))}
        </ul>

        <button
          type="button"
          className="home-entry-login-promo__cta"
          onClick={onLoginClick}
        >
          立即登录领取
        </button>
      </aside>
    </div>,
    document.body,
  );
};
