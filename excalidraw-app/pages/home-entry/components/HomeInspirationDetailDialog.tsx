import clsx from "clsx";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";

import {
  type ChatMouseLogHistoryDetailItem,
  type HbConfigDetailData,
} from "../../../api/v1";
import { DesignAssistantChatReplayPanel } from "../../../components/design-assistant/DesignAssistantChatReplay";
import {
  HomeCreditsDetailCloseIcon,
  HomeEyeIcon,
  HomeHeartIcon,
  HomeInspirationVideoBadgeIcon,
} from "../../../components/icons";
import { useAtomValue } from "../../../app-jotai";
import {
  chatTurnFromHistoryDetailItem,
  clampProjectTitleForCreate,
  copyHbProjectFromTemplateAndNavigateWithToast,
  DEFAULT_PROJECT_DISPLAY_TITLE,
  formatCompactCount,
  inspirationItemsAtom,
  isAppUserLoggedIn,
  mediaTypeForSkillModel,
  requestOpenHomeLoginDialog,
} from "../../../lib";

import { useHomeInspirationFavoriteToggle } from "../hooks/useHomeInspirationFavoriteToggle";

import type { InspirationDetailSession } from "../hooks/useHomeInspirationDetailOpen";

type HomeInspirationDetailDialogProps = {
  session: InspirationDetailSession | null;
  onClose: () => void;
  onFavoriteChange: (isFavorited: boolean) => void;
};

type PreviewItem = {
  id: string;
  type: "image" | "video";
  viewPath: string;
  sourceItem?: ChatMouseLogHistoryDetailItem;
};

const LOADING_THUMB_COUNT = 4;

/** 滚轮累计阈值，避免一次手势切换多张 */
const PREVIEW_WHEEL_INDEX_THRESHOLD = 26;
/** 两次索引切换之间的最短间隔 */
const PREVIEW_WHEEL_INDEX_COOLDOWN_MS = 480;

const buildPreviewItems = (detail: HbConfigDetailData): PreviewItem[] => {
  const sessionItems = detail.session_messages?.items ?? [];
  return [...sessionItems]
    .reverse()
    .filter((item) => item.generated_file?.viewPath?.trim())
    .map((item) => {
      const mediaType = mediaTypeForSkillModel(item.model);
      return {
        id: item.id,
        type: mediaType,
        viewPath: item.generated_file!.viewPath,
        sourceItem: item,
      };
    });
};

const HomeInspirationDetailLoading: React.FC = () => (
  <div className="home-entry-inspiration-detail-dialog__stage">
    <aside
      className="home-entry-inspiration-detail-dialog__thumbs home-entry-inspiration-detail-dialog__thumbs--loading"
      aria-hidden
    >
      {Array.from({ length: LOADING_THUMB_COUNT }, (_, index) => (
        <div
          key={index}
          className="home-entry-inspiration-detail-dialog__thumb-skeleton home-entry-skeleton__bone"
        />
      ))}
    </aside>
    <div
      className="home-entry-inspiration-detail-dialog__preview home-entry-inspiration-detail-dialog__preview--loading"
      aria-busy="true"
      aria-label="加载中"
    >
      <div className="home-entry-inspiration-detail-dialog__preview-skeleton home-entry-skeleton__bone" />
    </div>
  </div>
);

const HomeInspirationDetailChatAsideLoading: React.FC = () => (
  <div
    className="home-entry-inspiration-detail-dialog__chat-aside"
    aria-busy="true"
    aria-label="对话加载中"
  >
    <div className="home-entry-inspiration-detail-dialog__chat-top">
      <div className="home-entry-inspiration-detail-dialog__chat-title-skeleton home-entry-skeleton__bone" />
      <div className="home-entry-inspiration-detail-dialog__chat-stats-skeleton">
        <div className="home-entry-inspiration-detail-dialog__chat-stat-skeleton home-entry-skeleton__bone" />
        <div className="home-entry-inspiration-detail-dialog__chat-stat-skeleton home-entry-skeleton__bone" />
      </div>
    </div>
    <div className="home-entry-inspiration-detail-dialog__chat-replay home-entry-inspiration-detail-dialog__chat-replay--loading">
      <div className="home-entry-inspiration-detail-dialog__chat-turn-skeleton">
        <div className="home-entry-inspiration-detail-dialog__chat-user-skeleton home-entry-skeleton__bone" />
        <div className="home-entry-inspiration-detail-dialog__chat-assistant-skeleton home-entry-skeleton__bone" />
      </div>
    </div>
  </div>
);

export const HomeInspirationDetailDialog: React.FC<
  HomeInspirationDetailDialogProps
> = ({ session, onClose, onFavoriteChange }) => {
  const navigate = useNavigate();

  const detail = session?.detail ?? null;
  const loading = session?.loading ?? false;
  const error = session?.error ?? null;
  const fallbackTitle = session?.fallbackTitle;

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [makingSame, setMakingSame] = useState(false);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLElement>(null);
  const previewWheelDeltaRef = useRef(0);
  const previewWheelLastSwitchAtRef = useRef(0);

  const inspirationItems = useAtomValue(inspirationItemsAtom);

  const syncedClickCount = useMemo(() => {
    if (!session) {
      return 0;
    }
    const fromList =
      inspirationItems.find((item) => item.id === session.configId)
        ?.click_count ?? 0;
    const fromDetail = detail?.click_count ?? 0;
    return Math.max(fromList, fromDetail);
  }, [detail?.click_count, inspirationItems, session]);

  const isFavorited = useMemo(() => {
    if (!session) {
      return false;
    }
    const listItem = inspirationItems.find(
      (item) => item.id === session.configId,
    );
    if (listItem != null) {
      return listItem.is_favorited ?? false;
    }
    return detail?.is_favorited ?? false;
  }, [detail?.is_favorited, inspirationItems, session]);

  const { toggleFavorite, favoritePending } = useHomeInspirationFavoriteToggle(
    session?.configId ?? "",
    isFavorited,
    { onFavoriteChange },
  );

  const previewItems = useMemo(
    () => (detail ? buildPreviewItems(detail) : []),
    [detail],
  );

  const chatTurns = useMemo(() => {
    const items = detail?.session_messages?.items;
    if (!items?.length) {
      return [];
    }
    return [...items]
      .reverse()
      .map((row) => chatTurnFromHistoryDetailItem(row));
  }, [detail]);

  const safeSelectedIndex =
    previewItems.length === 0
      ? 0
      : Math.min(selectedIndex, previewItems.length - 1);
  const selectedPreview = previewItems[safeSelectedIndex];

  const title = detail?.mbmc?.trim() || fallbackTitle?.trim() || "灵感详情";
  const showChatAside = !error && (loading || previewItems.length > 0);

  const closeDialog = useCallback(() => {
    if (makingSame) {
      return;
    }
    onClose();
  }, [makingSame, onClose]);

  useEffect(() => {
    if (!detail) {
      setSelectedIndex(0);
      return;
    }
    setSelectedIndex(0);
  }, [detail, previewItems.length, session?.configId]);

  useEffect(() => {
    if (!session) {
      return;
    }
    document.documentElement.classList.add(
      "home-entry-inspiration-detail-open",
    );
    return () => {
      document.documentElement.classList.remove(
        "home-entry-inspiration-detail-open",
      );
    };
  }, [session]);

  useEffect(() => {
    const backdrop = backdropRef.current;
    if (!session || !backdrop) {
      return;
    }

    const blockBackdropWheel = (event: WheelEvent) => {
      event.preventDefault();
    };

    backdrop.addEventListener("wheel", blockBackdropWheel, { passive: false });
    return () => {
      backdrop.removeEventListener("wheel", blockBackdropWheel);
    };
  }, [session]);

  useEffect(() => {
    if (!session) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDialog();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeDialog, session]);

  useEffect(() => {
    const thumbs = thumbsRef.current;
    if (!thumbs || loading || error) {
      return;
    }

    const isolateWheel = (event: WheelEvent) => {
      event.stopPropagation();
    };

    thumbs.addEventListener("wheel", isolateWheel);
    return () => {
      thumbs.removeEventListener("wheel", isolateWheel);
    };
  }, [error, loading, previewItems.length, session?.configId]);

  useEffect(() => {
    const preview = previewStageRef.current;
    const thumbs = thumbsRef.current;
    const itemCount = previewItems.length;
    if (!preview || itemCount <= 1 || loading || error) {
      return;
    }

    const onWheel = (event: WheelEvent) => {
      if (thumbs?.contains(event.target as Node)) {
        return;
      }
      if (!preview.contains(event.target as Node)) {
        return;
      }

      event.preventDefault();

      const now = Date.now();
      if (
        now - previewWheelLastSwitchAtRef.current <
        PREVIEW_WHEEL_INDEX_COOLDOWN_MS
      ) {
        return;
      }

      previewWheelDeltaRef.current += event.deltaY;
      const accumulated = previewWheelDeltaRef.current;
      if (Math.abs(accumulated) < PREVIEW_WHEEL_INDEX_THRESHOLD) {
        return;
      }

      const step = accumulated > 0 ? 1 : -1;
      previewWheelDeltaRef.current = 0;
      previewWheelLastSwitchAtRef.current = now;
      setSelectedIndex((prev) => {
        const next = Math.min(Math.max(prev + step, 0), itemCount - 1);
        if (next === prev) {
          previewWheelDeltaRef.current = 0;
        }
        return next;
      });
    };

    preview.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      preview.removeEventListener("wheel", onWheel);
      previewWheelDeltaRef.current = 0;
      previewWheelLastSwitchAtRef.current = 0;
    };
  }, [error, loading, previewItems.length, session?.configId]);

  useEffect(() => {
    const container = thumbsRef.current;
    if (!container || loading || error || previewItems.length === 0) {
      return;
    }

    const activeThumb = container.querySelector<HTMLElement>(
      `[data-thumb-index="${safeSelectedIndex}"]`,
    );
    activeThumb?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [
    error,
    loading,
    previewItems.length,
    safeSelectedIndex,
    session?.configId,
  ]);

  const handleMakeSame = useCallback(async () => {
    if (
      !session?.configId ||
      makingSame ||
      error ||
      !detail ||
      previewItems.length === 0
    ) {
      return;
    }
    if (!isAppUserLoggedIn()) {
      requestOpenHomeLoginDialog();
      return;
    }

    const projectTitle = clampProjectTitleForCreate(
      detail?.mbmc || fallbackTitle || DEFAULT_PROJECT_DISPLAY_TITLE,
    );

    setMakingSame(true);
    try {
      await copyHbProjectFromTemplateAndNavigateWithToast(navigate, {
        hbConfigId: session.configId,
        title: projectTitle,
      });
    } finally {
      setMakingSame(false);
    }
  }, [
    detail,
    error,
    fallbackTitle,
    makingSame,
    navigate,
    previewItems.length,
    session?.configId,
  ]);

  if (!session) {
    return null;
  }

  return createPortal(
    <div className="home-entry-inspiration-detail-dialog" role="presentation">
      <button
        ref={backdropRef}
        type="button"
        className={clsx(
          "home-entry-inspiration-detail-dialog__backdrop",
          makingSame &&
            "home-entry-inspiration-detail-dialog__backdrop--locked",
        )}
        aria-label="关闭"
        aria-disabled={makingSame}
        onClick={closeDialog}
      />
      <div className="home-entry-inspiration-detail-dialog__panel-shell">
        <div
          className="home-entry-inspiration-detail-dialog__panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby={
            !loading && !error && previewItems.length > 0
              ? "home-entry-inspiration-detail-dialog-title"
              : undefined
          }
          aria-label={
            loading || error || previewItems.length === 0 ? title : undefined
          }
          aria-busy={loading || makingSame}
        >
          <div
            className={clsx(
              "home-entry-inspiration-detail-dialog__content",
              !showChatAside &&
                "home-entry-inspiration-detail-dialog__content--no-chat",
            )}
          >
            <div className="home-entry-inspiration-detail-dialog__main-column">
              <div className="home-entry-inspiration-detail-dialog__header">
                <div className="home-entry-inspiration-detail-dialog__actions">
                  <button
                    type="button"
                    className="home-entry-inspiration-detail-dialog__btn home-entry-inspiration-detail-dialog__btn--primary"
                    disabled={
                      loading ||
                      makingSame ||
                      !session.configId ||
                      !!error ||
                      !detail ||
                      previewItems.length === 0
                    }
                    onClick={() => void handleMakeSame()}
                  >
                    做同款
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="home-entry-inspiration-detail-dialog__main">
                  <HomeInspirationDetailLoading />
                </div>
              ) : error ? (
                <p className="home-entry-inspiration-detail-dialog__error">
                  {error}
                </p>
              ) : previewItems.length === 0 ? (
                <p className="home-entry-inspiration-detail-dialog__empty">
                  暂无预览内容
                </p>
              ) : (
                <div className="home-entry-inspiration-detail-dialog__main">
                  <div className="home-entry-inspiration-detail-dialog__stage">
                    <aside
                      ref={thumbsRef}
                      className="home-entry-inspiration-detail-dialog__thumbs"
                      aria-label="生成结果缩略图"
                    >
                      {previewItems.map((item, index) => (
                        <button
                          key={item.id}
                          type="button"
                          data-thumb-index={index}
                          className={clsx(
                            "home-entry-inspiration-detail-dialog__thumb",
                            index === safeSelectedIndex &&
                              "home-entry-inspiration-detail-dialog__thumb--active",
                          )}
                          aria-label={`预览第 ${index + 1} 张`}
                          aria-pressed={index === safeSelectedIndex}
                          onClick={() => setSelectedIndex(index)}
                        >
                          {item.type === "video" ? (
                            <video
                              src={item.viewPath}
                              muted
                              playsInline
                              preload="metadata"
                              aria-hidden
                            />
                          ) : (
                            <img src={item.viewPath} alt="" loading="lazy" />
                          )}
                          {item.type === "video" ? (
                            <span className="home-entry-inspiration-detail-dialog__thumb-play">
                              <HomeInspirationVideoBadgeIcon size={32} />
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </aside>

                    <div
                      ref={previewStageRef}
                      className="home-entry-inspiration-detail-dialog__preview"
                    >
                      {selectedPreview?.type === "video" ? (
                        <video
                          key={selectedPreview.id}
                          className="home-entry-inspiration-detail-dialog__preview-media"
                          src={selectedPreview.viewPath}
                          controls
                          playsInline
                          preload="metadata"
                        />
                      ) : selectedPreview ? (
                        <img
                          key={selectedPreview.id}
                          className="home-entry-inspiration-detail-dialog__preview-media"
                          src={selectedPreview.viewPath}
                          alt={title}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {showChatAside ? (
              <div className="home-entry-inspiration-detail-dialog__chat-slot">
                {loading ? (
                  <HomeInspirationDetailChatAsideLoading />
                ) : (
                  <div className="home-entry-inspiration-detail-dialog__chat-aside">
                    <div className="home-entry-inspiration-detail-dialog__chat-top">
                      <h2
                        id="home-entry-inspiration-detail-dialog-title"
                        className="home-entry-inspiration-detail-dialog__chat-title"
                      >
                        {title}
                      </h2>
                      <div className="home-entry-inspiration-detail-dialog__chat-stats">
                        <span
                          className="home-entry-inspiration-detail-dialog__chat-stat"
                          title="浏览量"
                        >
                          <HomeEyeIcon size={14} />
                          {formatCompactCount(syncedClickCount)}
                        </span>
                        <button
                          type="button"
                          className={clsx(
                            "home-entry-inspiration-detail-dialog__chat-stat",
                            "home-entry-inspiration-detail-dialog__chat-stat--like",
                            isFavorited &&
                              "home-entry-inspiration-detail-dialog__chat-stat--like-active",
                          )}
                          title={isFavorited ? "取消收藏" : "收藏"}
                          aria-label={isFavorited ? "取消收藏" : "收藏"}
                          aria-pressed={isFavorited}
                          disabled={favoritePending}
                          onClick={() => void toggleFavorite()}
                        >
                          <HomeHeartIcon size={14} filled={isFavorited} />
                        </button>
                      </div>
                    </div>
                    <DesignAssistantChatReplayPanel
                      className="home-entry-inspiration-detail-dialog__chat-replay"
                      turns={chatTurns}
                      activeTurnId={selectedPreview?.sourceItem?.id ?? null}
                      excalidrawAPI={null}
                    />
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <button
        type="button"
        className="home-entry-inspiration-detail-dialog__close"
        aria-label="关闭"
        disabled={makingSame}
        onClick={closeDialog}
      >
        <HomeCreditsDetailCloseIcon size={18} />
      </button>
    </div>,
    document.body,
  );
};
