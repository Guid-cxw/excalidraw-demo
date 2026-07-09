import React, { useCallback, useState } from "react";

import qrcodeImage from "../../../static/image/qrcode.png";
import {
  HomeHeaderGiftIcon,
  HomeHeaderQqIcon,
} from "../../../components/icons";

import { HomeEntryInviteDialog } from "./HomeEntryInviteDialog";

const HomeEntryQuickActionContactPopover: React.FC = () => (
  <div
    className="home-entry-user-center__contact-popover"
    role="dialog"
    aria-modal="false"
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

export const HomeEntryQuickActions: React.FC = () => {
  const [inviteOpen, setInviteOpen] = useState(false);

  const openInviteDialog = useCallback(() => {
    setInviteOpen(true);
  }, []);

  const closeInviteDialog = useCallback(() => {
    setInviteOpen(false);
  }, []);

  return (
    <>
      <div className="home-entry-header__quick-actions" aria-label="快捷入口">
        <div className="home-entry-header__quick-action-wrap">
          <button
            type="button"
            className="home-entry-header__quick-action home-entry-header__quick-action--contact"
            aria-label="联系我们"
          >
            <HomeHeaderQqIcon />
          </button>
          <HomeEntryQuickActionContactPopover />
        </div>

        <button
          type="button"
          className="home-entry-header__quick-action home-entry-header__quick-action--invite"
          aria-label="邀请有礼"
          onClick={openInviteDialog}
        >
          <HomeHeaderGiftIcon />
        </button>
      </div>

      <HomeEntryInviteDialog open={inviteOpen} onClose={closeInviteDialog} />
    </>
  );
};
