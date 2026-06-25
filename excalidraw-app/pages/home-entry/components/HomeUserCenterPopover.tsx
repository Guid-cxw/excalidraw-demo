import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  formatV1RequestError,
  getHbUserQingfengSsoRedirect,
} from "../../../api/v1";
import {
  HomeUserCenterCreditsIcon,
  HomeUserCenterKeyIcon,
  HomeUserCenterLogoutIcon,
  HomeUserCenterMailIcon,
} from "../../../components/icons/homeUserCenterIcons";
import { useCloseOnPointerDownOutside } from "../../../components/composer/useCloseOnPointerDownOutside";
import { AppUserBalanceDisplay } from "../../../components/AppUserBalanceDisplay";
import { showAppToast } from "../../../lib/app/appToast";
import {
  readAppV1UserPhoneFromLocalStorage,
  requestOpenAppV1ApiKeyConfig,
} from "../../../lib/app/appClientUtils";
import qrcodeImage from "../../../static/image/qrcode.png";
import {
  APP_V1_USER_BALANCE_CHANGED_EVENT,
  isAppUserLoggedIn,
  logoutAppUserSession,
  readAppV1UserCreditsBalance,
} from "../../../lib/app/appUser";
import { requestOpenHomeCreditsDetailDialog } from "../../../lib/home-entry/homeDialogs";

type HomeUserCenterPopoverProps = {
  open: boolean;
  anchorRef: React.RefObject<HTMLDivElement | null>;
  panelRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  /** 首页侧栏右侧；画布积分徽章头像下方 */
  placement?: "sidebar" | "below";
};

type MenuItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
};

const HomeUserCenterMenuItemContent: React.FC<{
  icon: React.ReactNode;
  label: string;
}> = ({ icon, label }) => (
  <>
    <span className="home-entry-user-center__menu-icon" aria-hidden>
      {icon}
    </span>
    <span className="home-entry-user-center__menu-label">{label}</span>
  </>
);

const HomeUserCenterContactPopover: React.FC<{
  popoverRef: React.RefObject<HTMLDivElement | null>;
  visible: boolean;
  onMouseEnter: () => void;
  onMouseLeave: (event: React.MouseEvent<HTMLElement>) => void;
}> = ({ popoverRef, visible, onMouseEnter, onMouseLeave }) => (
  <div
    ref={popoverRef}
    className={clsx(
      "home-entry-user-center__contact-popover",
      visible && "home-entry-user-center__contact-popover--visible",
    )}
    onMouseEnter={onMouseEnter}
    onMouseLeave={onMouseLeave}
  >
    <img
      className="home-entry-user-center__contact-qrcode"
      src={qrcodeImage}
      alt="官方客服微信二维码"
      width={160}
      height={160}
      draggable={false}
    />
    <p className="home-entry-user-center__contact-popover-text home-entry-user-center__contact-popover-text--title">
      官方客服微信
    </p>
    <p className="home-entry-user-center__contact-popover-text home-entry-user-center__contact-popover-text--hours">
      服务时间：09:00-18:00 (工作日)
    </p>
  </div>
);

function renderMaskedPhoneDisplay(phone: string): React.ReactNode {
  const trimmed = phone.trim();
  if (!trimmed) {
    return "——";
  }

  const match = trimmed.match(/^(\d+)([x*]+)(\d+)$/i);
  if (!match) {
    return trimmed;
  }

  const [, prefix, mask, suffix] = match;
  return (
    <>
      <span className="home-entry-user-center__phone-part">{prefix}</span>
      <span className="home-entry-user-center__phone-mask">
        {mask.split("").map((char, index) => (
          <span key={index} className="home-entry-user-center__phone-mask-char">
            {char}
          </span>
        ))}
      </span>
      <span className="home-entry-user-center__phone-part">{suffix}</span>
    </>
  );
}

export const HomeUserCenterPopover: React.FC<HomeUserCenterPopoverProps> = ({
  open,
  anchorRef,
  panelRef,
  onClose,
  placement = "sidebar",
}) => {
  const [phone, setPhone] = useState("");
  const [balance, setBalance] = useState(readAppV1UserCreditsBalance());
  const [isRechargeLoading, setIsRechargeLoading] = useState(false);
  const [isContactPopoverVisible, setIsContactPopoverVisible] = useState(false);
  const contactItemRef = useRef<HTMLLIElement>(null);
  const contactPopoverRef = useRef<HTMLDivElement>(null);
  const contactPopoverHideTimerRef = useRef<number | null>(null);

  const syncContactPopoverPosition = useCallback(() => {
    const panel = panelRef.current;
    const item = contactItemRef.current;
    if (!panel || !item) {
      return;
    }

    const bottom = panel.offsetHeight - item.offsetTop - item.offsetHeight;
    panel.style.setProperty("--contact-popover-bottom", `${bottom}px`);
  }, [panelRef]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }

    const panel = panelRef.current;
    if (!panel) {
      return;
    }

    syncContactPopoverPosition();

    const resizeObserver = new ResizeObserver(syncContactPopoverPosition);
    resizeObserver.observe(panel);
    window.addEventListener("resize", syncContactPopoverPosition);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", syncContactPopoverPosition);
    };
  }, [open, panelRef, syncContactPopoverPosition]);

  const clearContactPopoverHideTimer = useCallback(() => {
    if (contactPopoverHideTimerRef.current !== null) {
      window.clearTimeout(contactPopoverHideTimerRef.current);
      contactPopoverHideTimerRef.current = null;
    }
  }, []);

  const showContactPopover = useCallback(() => {
    clearContactPopoverHideTimer();
    setIsContactPopoverVisible(true);
  }, [clearContactPopoverHideTimer]);

  const scheduleHideContactPopover = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      clearContactPopoverHideTimer();
      const relatedTarget = event.relatedTarget;
      if (
        relatedTarget instanceof Node &&
        (contactItemRef.current?.contains(relatedTarget) ||
          contactPopoverRef.current?.contains(relatedTarget))
      ) {
        return;
      }

      contactPopoverHideTimerRef.current = window.setTimeout(() => {
        setIsContactPopoverVisible(false);
        contactPopoverHideTimerRef.current = null;
      }, 120);
    },
    [clearContactPopoverHideTimer],
  );

  useEffect(() => {
    if (!open) {
      clearContactPopoverHideTimer();
      setIsContactPopoverVisible(false);
    }
  }, [clearContactPopoverHideTimer, open]);

  useEffect(() => {
    return () => {
      clearContactPopoverHideTimer();
    };
  }, [clearContactPopoverHideTimer]);

  const refreshProfile = useCallback(() => {
    setPhone(readAppV1UserPhoneFromLocalStorage());
    setBalance(readAppV1UserCreditsBalance());
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    refreshProfile();
  }, [open, refreshProfile]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onBalanceChanged = () => refreshProfile();
    window.addEventListener(
      APP_V1_USER_BALANCE_CHANGED_EVENT,
      onBalanceChanged,
    );
    return () => {
      window.removeEventListener(
        APP_V1_USER_BALANCE_CHANGED_EVENT,
        onBalanceChanged,
      );
    };
  }, [open, refreshProfile]);

  useCloseOnPointerDownOutside(open, anchorRef, panelRef, onClose);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  const onLogout = useCallback(() => {
    logoutAppUserSession();
    onClose();
    window.location.reload();
  }, [onClose]);

  const onOpenApiKeyConfig = useCallback(() => {
    onClose();
    requestOpenAppV1ApiKeyConfig();
  }, [onClose]);

  const onOpenCreditsDetail = useCallback(() => {
    onClose();
    requestOpenHomeCreditsDetailDialog();
  }, [onClose]);

  const onRecharge = useCallback(async () => {
    if (isRechargeLoading) {
      return;
    }

    setIsRechargeLoading(true);
    try {
      const { redirectUrl } = await getHbUserQingfengSsoRedirect("account");
      onClose();
      window.open(redirectUrl, "_blank", "noopener noreferrer");
    } catch (error) {
      showAppToast(
        formatV1RequestError(error, "获取充值地址失败，请稍后重试"),
        "error",
      );
    } finally {
      setIsRechargeLoading(false);
    }
  }, [isRechargeLoading, onClose]);

  const actionMenuItems = useMemo<MenuItem[]>(
    () => [
      {
        id: "api-key",
        label: "密钥管理",
        icon: <HomeUserCenterKeyIcon />,
        onClick: onOpenApiKeyConfig,
      },
      {
        id: "credits-detail",
        label: "积分明细",
        icon: <HomeUserCenterCreditsIcon />,
        onClick: onOpenCreditsDetail,
      },
    ],
    [onOpenApiKeyConfig, onOpenCreditsDetail],
  );

  if (!open || !isAppUserLoggedIn()) {
    return null;
  }

  return (
    <div
      ref={panelRef}
      className={clsx(
        "home-entry-user-center",
        placement === "below" && "home-entry-user-center--below",
      )}
      role="dialog"
      aria-modal="true"
      aria-label="个人中心"
    >
      <section className="home-entry-user-center__card">
        <div className="home-entry-user-center__avatar-wrap">
          <img
            className="home-entry-user-center__avatar"
            src={`${import.meta.env.BASE_URL}qinghui.png`}
            alt=""
            width={56}
            height={56}
            draggable={false}
          />
        </div>
        <div className="home-entry-user-center__phone-row">
          <span className="home-entry-user-center__phone">
            {renderMaskedPhoneDisplay(phone)}
          </span>
          <button
            type="button"
            className="home-entry-user-center__recharge"
            disabled={isRechargeLoading}
            onClick={onRecharge}
          >
            {isRechargeLoading ? "跳转中..." : "立即充值"}
          </button>
        </div>
        <div
          className="home-entry-user-center__divider"
          role="separator"
          aria-hidden
        />
        <div className="home-entry-user-center__balance-row">
          <span className="home-entry-user-center__balance-label">
            账户余额
          </span>
          <AppUserBalanceDisplay
            className="home-entry-user-center__balance-value"
            balance={balance}
          />
        </div>
      </section>

      <ul className="home-entry-user-center__menu">
        {actionMenuItems.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="home-entry-user-center__menu-item"
              onClick={item.onClick}
            >
              <HomeUserCenterMenuItemContent
                icon={item.icon}
                label={item.label}
              />
            </button>
          </li>
        ))}
        <li
          ref={contactItemRef}
          className="home-entry-user-center__menu-item--contact-row"
          onMouseEnter={showContactPopover}
          onMouseLeave={scheduleHideContactPopover}
        >
          <div className="home-entry-user-center__menu-item home-entry-user-center__menu-item--contact">
            <HomeUserCenterMenuItemContent
              icon={<HomeUserCenterMailIcon />}
              label="联系我们"
            />
          </div>
        </li>
        <li>
          <button
            type="button"
            className="home-entry-user-center__menu-item home-entry-user-center__menu-item--danger"
            onClick={onLogout}
          >
            <HomeUserCenterMenuItemContent
              icon={<HomeUserCenterLogoutIcon />}
              label="退出登录"
            />
          </button>
        </li>
      </ul>

      <HomeUserCenterContactPopover
        popoverRef={contactPopoverRef}
        visible={isContactPopoverVisible}
        onMouseEnter={showContactPopover}
        onMouseLeave={scheduleHideContactPopover}
      />
    </div>
  );
};
