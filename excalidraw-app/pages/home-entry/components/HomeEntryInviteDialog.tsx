import React, { useCallback, useEffect } from "react";
import { createPortal } from "react-dom";

import { showAppToast } from "../../../lib/app/appToast";

const INVITE_COPY_TEXT =
  "宝子们，我发现一个AI图像视频宝藏产品 RunningHub！全球ComfyUI 开发者每天在此发布数百个超有趣超有用的AI应用，娱乐工作一网打尽。打开链接：https://rhtv.runninghub.cn/?inviteCode=h6dd20u9 注册领500RH币可以免费生成好多图片视频哦！";

const INVITE_RULES = [
  "每成功邀请一名新用户，您将获得500 RH币，被邀请用户获得500RH币，邀请送币有效期为372天，可用于平台内消费。",
  "被邀请者完成邀请码绑定后，RH币将即时到账，您可以在【消费记录 - 算力获取明细】中查看相关信息。",
  "用户不得通过任何不正当或作弊手段参与本活动。如果发现有违规行为，平台有权利立即限制或取消该用户参与活动的资格，并可取消奖励及追讨已发放奖励。",
  "本活动的最终解释权归平台所有，平台有权根据实际情况对活动规则进行调整。",
] as const;

const HomeEntryInviteEmptyIcon: React.FC = () => (
  <svg width="100" height="100" viewBox="0 0 100 100" fill="none" aria-hidden>
    <ellipse cx="50" cy="60" rx="22" ry="9" fill="#E8F2FF" />
    <path
      d="M50 37c8.7 0 15.7 4 15.7 8.8 0 4.9-7 8.9-15.7 8.9s-15.7-4-15.7-8.9C34.3 41 41.3 37 50 37Z"
      fill="#BBD8FF"
    />
    <circle cx="42" cy="45" r="2.3" fill="#0C69E3" fillOpacity="0.42" />
    <circle cx="50" cy="45" r="2.3" fill="#0C69E3" fillOpacity="0.42" />
    <circle cx="58" cy="45" r="2.3" fill="#0C69E3" fillOpacity="0.42" />
    <path d="M50 30v7" stroke="#7EB7FF" strokeWidth="3" strokeLinecap="round" />
    <circle cx="50" cy="27" r="2.5" fill="#7EB7FF" />
    <path
      d="M45.5 53h9L61 83H39l6.5-30Z"
      fill="url(#home-entry-invite-empty-beam)"
    />
    <path
      d="M66.5 34.5l5-3M67 42h6M65 28.5l3-4"
      stroke="#7EB7FF"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <defs>
      <linearGradient
        id="home-entry-invite-empty-beam"
        x1="50"
        y1="53"
        x2="50"
        y2="83"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="#BBD8FF" stopOpacity="0.76" />
        <stop offset="1" stopColor="#BBD8FF" stopOpacity="0" />
      </linearGradient>
    </defs>
  </svg>
);

const HomeEntryInviteCloseIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
    <path
      d="M4.5 4.5l9 9M13.5 4.5l-9 9"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

const HomeEntryInviteShareIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
    <circle cx="9" cy="9" r="9" fill="#FFFFFF" fillOpacity="0.24" />
    <path
      d="M6.4 9h5.2M9.9 6.1 12.8 9l-2.9 2.9"
      stroke="#fff"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

type HomeEntryInviteDialogProps = {
  open: boolean;
  onClose: () => void;
};

export const HomeEntryInviteDialog: React.FC<HomeEntryInviteDialogProps> = ({
  open,
  onClose,
}) => {
  const onCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(INVITE_COPY_TEXT);
      showAppToast("分享链接已复制", "success");
    } catch {
      showAppToast("复制失败", "error");
    }
  }, []);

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

  if (!open) {
    return null;
  }

  return createPortal(
    <div className="home-entry-invite-dialog" role="presentation">
      <button
        type="button"
        className="home-entry-invite-dialog__backdrop"
        aria-label="关闭"
        onClick={onClose}
      />
      <div
        className="home-entry-invite-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-entry-invite-dialog-title"
      >
        <button
          type="button"
          className="home-entry-invite-dialog__close"
          aria-label="关闭"
          onClick={onClose}
        >
          <HomeEntryInviteCloseIcon />
        </button>

        <div className="home-entry-invite-dialog__hero">
          <span className="home-entry-invite-dialog__coin home-entry-invite-dialog__coin--left" />
          <span className="home-entry-invite-dialog__coin home-entry-invite-dialog__coin--right" />
          <h2
            id="home-entry-invite-dialog-title"
            className="home-entry-invite-dialog__title"
          >
            邀请1名新用户可得500RH币
          </h2>
          <p className="home-entry-invite-dialog__subtitle">新用户得500RH币</p>
        </div>

        <section className="home-entry-invite-dialog__share-card">
          <div className="home-entry-invite-dialog__share-head">
            <h3 className="home-entry-invite-dialog__section-title">
              邀请好友链接
            </h3>
            <button
              type="button"
              className="home-entry-invite-dialog__share-btn"
              onClick={onCopyLink}
            >
              <span>复制分享链接</span>
              <HomeEntryInviteShareIcon />
            </button>
          </div>
          <div className="home-entry-invite-dialog__share-body">
            {INVITE_COPY_TEXT}
          </div>
        </section>

        <section className="home-entry-invite-dialog__content">
          <div className="home-entry-invite-dialog__content-card">
            <h3 className="home-entry-invite-dialog__content-title home-entry-invite-dialog__content-title--active">
              邀请新用户
            </h3>
            <div className="home-entry-invite-dialog__empty-state">
              <HomeEntryInviteEmptyIcon />
              <p className="home-entry-invite-dialog__empty-text">
                暂无数据记录
              </p>
            </div>
          </div>

          <div className="home-entry-invite-dialog__content-card">
            <h3 className="home-entry-invite-dialog__content-title">
              活动说明
            </h3>
            <ol className="home-entry-invite-dialog__rules">
              {INVITE_RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ol>
          </div>
        </section>
      </div>
    </div>,
    document.body,
  );
};
