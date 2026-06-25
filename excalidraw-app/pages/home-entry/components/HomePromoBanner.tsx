import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  getHbUserQingfengSsoRedirect,
  formatV1RequestError,
} from "../../../api/v1";
import { HomePromoBannerCloseIcon } from "../../../components/icons/homeEntryIcons";
import {
  isAppUserLoggedIn,
  markHomePromoBannerDismissedThisLoad,
  requestOpenHomeLoginDialog,
  showAppToast,
  wasHomePromoBannerDismissedThisLoad,
} from "../../../lib";

/** 618 大促倒计时截止（北京时间） */
const PROMO_END_AT = new Date("2026-07-21T23:59:59+08:00").getTime();
const EXPIRED_SNAPSHOT = "expired";

const formatCountdownSnapshot = (remainingMs: number): string => {
  if (remainingMs <= 0) {
    return EXPIRED_SNAPSHOT;
  }

  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  return `${pad(days)}:${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};

const parseCountdownGroups = (snapshot: string): string[][] | null => {
  if (snapshot === EXPIRED_SNAPSHOT) {
    return null;
  }

  return snapshot.split(":").map((unit) => [...unit]);
};

const PromoCountdown: React.FC<{ groups: string[][] }> = ({ groups }) => {
  const label = groups
    .map((group, index) => {
      const unit = ["天", "时", "分", "秒"][index] ?? "";
      return `${group.join("")}${unit}`;
    })
    .join(" ");

  return (
    <span
      className="home-entry-promo-banner__countdown"
      aria-label={`活动剩余 ${label}`}
    >
      {groups.map((group, groupIndex) => (
        <React.Fragment key={groupIndex}>
          {groupIndex > 0 ? (
            <span
              className="home-entry-promo-banner__countdown-sep"
              aria-hidden
            >
              :
            </span>
          ) : null}
          <span className="home-entry-promo-banner__digit-group">
            {group.map((digit, digitIndex) => (
              <span key={digitIndex} className="home-entry-promo-banner__digit">
                {digit}
              </span>
            ))}
          </span>
        </React.Fragment>
      ))}
    </span>
  );
};

const emptySubscribe = (_onStoreChange: () => void) => () => {};

const subscribeToCountdown = (onStoreChange: () => void) => {
  const timerId = window.setInterval(onStoreChange, 1000);
  return () => {
    window.clearInterval(timerId);
  };
};

const getCountdownSnapshot = () =>
  formatCountdownSnapshot(PROMO_END_AT - Date.now());

export const HomePromoBanner: React.FC = () => {
  const [visible, setVisible] = useState(
    () => !wasHomePromoBannerDismissedThisLoad(),
  );
  const bannerRef = useRef<HTMLDivElement>(null);
  const isCtaLoadingRef = useRef(false);
  const countdownSnapshot = useSyncExternalStore(
    visible ? subscribeToCountdown : emptySubscribe,
    getCountdownSnapshot,
    getCountdownSnapshot,
  );
  const countdownGroups = useMemo(
    () => parseCountdownGroups(countdownSnapshot),
    [countdownSnapshot],
  );
  const isExpired = countdownGroups === null;

  useEffect(() => {
    if (!visible || isExpired) {
      document.documentElement.style.removeProperty(
        "--home-promo-banner-height",
      );
      return;
    }

    const banner = bannerRef.current;
    if (!banner) {
      return;
    }

    const syncBannerHeight = () => {
      document.documentElement.style.setProperty(
        "--home-promo-banner-height",
        `${banner.offsetHeight}px`,
      );
    };

    syncBannerHeight();

    const resizeObserver = new ResizeObserver(syncBannerHeight);
    resizeObserver.observe(banner);

    return () => {
      resizeObserver.disconnect();
      document.documentElement.style.removeProperty(
        "--home-promo-banner-height",
      );
    };
  }, [visible, isExpired]);

  const dismissBanner = useCallback(() => {
    markHomePromoBannerDismissedThisLoad();
    setVisible(false);
  }, []);

  const onCtaClick = useCallback(async () => {
    if (!isAppUserLoggedIn()) {
      requestOpenHomeLoginDialog();
      return;
    }

    if (isCtaLoadingRef.current) {
      return;
    }

    isCtaLoadingRef.current = true;
    try {
      const { redirectUrl } = await getHbUserQingfengSsoRedirect("account");
      window.open(redirectUrl, "_blank", "noopener noreferrer");
    } catch (error) {
      showAppToast(
        formatV1RequestError(error, "获取充值地址失败，请稍后重试"),
        "error",
      );
    } finally {
      isCtaLoadingRef.current = false;
    }
  }, []);

  if (!visible || isExpired) {
    return null;
  }

  return (
    <div
      ref={bannerRef}
      className="home-entry-promo-banner"
      role="region"
      aria-label="限时活动推广"
    >
      <div className="home-entry-promo-banner__inner">
        <PromoCountdown groups={countdownGroups} />

        <p className="home-entry-promo-banner__message">
          <span className="home-entry-promo-banner__emoji" aria-hidden>
            ⏳
          </span>
          年度最低价最后机会：年中大促限时返场，升级会员低至 43 折。
        </p>

        <button
          type="button"
          className="home-entry-promo-banner__cta"
          onClick={onCtaClick}
        >
          立即升级
        </button>
      </div>

      <button
        type="button"
        className="home-entry-promo-banner__close"
        aria-label="关闭活动推广"
        onClick={dismissBanner}
      >
        <HomePromoBannerCloseIcon />
      </button>
    </div>
  );
};
