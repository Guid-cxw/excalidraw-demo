import clsx from "clsx";
import React, { useCallback, useRef, useState } from "react";

import {
  HomeEyeIcon,
  HomeHeartIcon,
  HomeInspirationVideoBadgeIcon,
} from "../../../components/icons";

import { useAtomValue } from "../../../app-jotai";

import {
  formatCompactCount,
  inspirationCategoryTabsAtom,
  inspirationItemsAtom,
  inspirationItemsCategoryLoadingAtom,
  inspirationItemsErrorAtom,
  inspirationItemsLoadingAtom,
  loadHomeInspirationItems,
} from "../../../lib";

import { useHomeInspirationCategorySwitchLayoutLock } from "../hooks/useHomeInspirationCategorySwitchLayoutLock";
import { useInspirationMasonryColumns } from "../hooks/useInspirationMasonryColumns";
import { useHomeInspirationLoadMore } from "../hooks/useHomeInspirationLoadMore";
import { useInspirationTabsPin } from "../hooks/useInspirationTabsPin";
import { useHomeInspirationDetailOpen } from "../hooks/useHomeInspirationDetailOpen";
import { useHomeInspirationFavoriteToggle } from "../hooks/useHomeInspirationFavoriteToggle";

import {
  HomeInspirationGridSkeleton,
  HomeInspirationSkeleton,
} from "./HomeEntrySkeleton";
import { HomeInspirationDetailDialog } from "./HomeInspirationDetailDialog";

import type { HbConfigListItem } from "../../../api/v1";

type InspirationCardProps = {
  item: HbConfigListItem;
  onOpen: (item: HbConfigListItem) => void;
};

const InspirationCard = React.memo<InspirationCardProps>(({ item, onOpen }) => {
  const isVideo = item.image_video_type === 1;
  const mediaSrc = item.fmtx ?? "";
  const isFavorited = item.is_favorited ?? false;
  const { toggleFavorite, favoritePending } = useHomeInspirationFavoriteToggle(
    item.id,
    isFavorited,
  );

  const handleClick = () => {
    onOpen(item);
  };

  const handleFavoriteClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    void toggleFavorite();
  };

  const handleMediaMouseEnter = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!isVideo) {
      return;
    }
    const video = event.currentTarget.querySelector("video");
    void video?.play();
  };

  const handleMediaMouseLeave = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!isVideo) {
      return;
    }
    const video = event.currentTarget.querySelector("video");
    if (!video) {
      return;
    }
    video.pause();
    video.currentTime = 0;
  };

  return (
    <article className="home-entry-inspiration__card">
      <button
        type="button"
        className="home-entry-inspiration__media"
        aria-label={item.mbmc?.trim() || "查看灵感详情"}
        onClick={handleClick}
        onMouseEnter={handleMediaMouseEnter}
        onMouseLeave={handleMediaMouseLeave}
      >
        {isVideo ? (
          <video
            src={mediaSrc}
            muted
            playsInline
            loop
            preload="metadata"
            aria-label={item.mbmc ?? ""}
          />
        ) : (
          <img src={mediaSrc} alt={item.mbmc ?? ""} loading="lazy" />
        )}
        {isVideo ? <HomeInspirationVideoBadgeIcon /> : null}
        <span className="home-entry-inspiration__media-caption">
          {item.mbmc ?? ""}
        </span>
      </button>
      <footer className="home-entry-inspiration__footer">
        <span className="home-entry-inspiration__stat" title="浏览量">
          <HomeEyeIcon size={14} />
          {formatCompactCount(item.click_count ?? 0)}
        </span>
        <button
          type="button"
          className={clsx(
            "home-entry-inspiration__stat",
            "home-entry-inspiration__stat--like",
            isFavorited && "home-entry-inspiration__stat--like-active",
          )}
          title={isFavorited ? "取消收藏" : "收藏"}
          aria-label={isFavorited ? "取消收藏" : "收藏"}
          aria-pressed={isFavorited}
          disabled={favoritePending}
          onClick={handleFavoriteClick}
        >
          <HomeHeartIcon size={14} filled={isFavorited} />
        </button>
      </footer>
    </article>
  );
});

InspirationCard.displayName = "InspirationCard";

const InspirationSection: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <section className="home-entry-section home-entry-section--inspiration">
    <h2 className="home-entry-section__title">灵感发现</h2>
    {children}
  </section>
);

export const HomeInspirationGallery: React.FC = () => {
  const categoryTabs = useAtomValue(inspirationCategoryTabsAtom);
  /** 与接口 `code` 一致；空串为「全部」 */
  const [category, setCategory] = useState("");
  const {
    session: detailSession,
    open: openInspirationDetail,
    close: closeInspirationDetail,
    patchDetailFavorite,
  } = useHomeInspirationDetailOpen();

  const items = useAtomValue(inspirationItemsAtom);
  const loading = useAtomValue(inspirationItemsLoadingAtom);
  const categoryLoading = useAtomValue(inspirationItemsCategoryLoadingAtom);
  const error = useAtomValue(inspirationItemsErrorAtom);

  const tabsSentinelRef = useRef<HTMLDivElement>(null);
  const tabsStickyRef = useRef<HTMLDivElement>(null);
  const { bodyRef, minHeight, lockLayout } =
    useHomeInspirationCategorySwitchLayoutLock(categoryLoading);

  const { isPinned, pinStyle, placeholderHeight } = useInspirationTabsPin(
    tabsSentinelRef,
    tabsStickyRef,
    !loading,
    categoryLoading,
  );

  const handleCategoryChange = useCallback(
    (code: string) => {
      if (code === category) {
        return;
      }
      lockLayout();
      setCategory(code);
      void loadHomeInspirationItems(code);
    },
    [category, lockLayout],
  );

  const handleOpenInspirationDetail = useCallback(
    (item: HbConfigListItem) => {
      openInspirationDetail(item);
    },
    [openInspirationDetail],
  );

  const { gridRef, columns } = useInspirationMasonryColumns(items);
  const { hasMore, loadingMore, sentinelRef } = useHomeInspirationLoadMore(
    !categoryLoading && items.length > 0,
  );

  if (loading) {
    return (
      <InspirationSection>
        <HomeInspirationSkeleton />
      </InspirationSection>
    );
  }

  if (error) {
    return (
      <InspirationSection>
        <p className="home-entry-inspiration__status">{error}</p>
      </InspirationSection>
    );
  }

  return (
    <InspirationSection>
      <HomeInspirationDetailDialog
        session={detailSession}
        onClose={closeInspirationDetail}
        onFavoriteChange={patchDetailFavorite}
      />
      <div
        ref={tabsSentinelRef}
        className="home-entry-inspiration__tabs-sentinel"
        aria-hidden
      />
      {isPinned && placeholderHeight > 0 ? (
        <div
          className="home-entry-inspiration__tabs-placeholder"
          style={{ height: placeholderHeight }}
          aria-hidden
        />
      ) : null}
      <div
        ref={tabsStickyRef}
        className={clsx(
          "home-entry-inspiration__tabs-sticky",
          isPinned && "home-entry-inspiration__tabs-sticky--pinned",
        )}
        style={isPinned ? pinStyle : undefined}
      >
        <div className="home-entry-inspiration__tabs" role="tablist">
          {categoryTabs.map((tab) => (
            <button
              key={tab.id || tab.code || tab.label}
              type="button"
              role="tab"
              aria-selected={category === tab.code}
              className={clsx(
                "home-entry-inspiration__tab",
                category === tab.code && "home-entry-inspiration__tab--active",
              )}
              onClick={() => handleCategoryChange(tab.code)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={bodyRef}
        className="home-entry-inspiration__body"
        style={minHeight !== undefined ? { minHeight } : undefined}
      >
        {items.length === 0 ? (
          categoryLoading ? (
            <HomeInspirationGridSkeleton />
          ) : (
            <p className="home-entry-inspiration__status">暂无灵感内容</p>
          )
        ) : (
          <>
            <div
              ref={gridRef}
              className={clsx(
                "home-entry-inspiration__grid",
                categoryLoading && "home-entry-inspiration__grid--loading",
              )}
              aria-busy={categoryLoading}
            >
              {columns.map((columnItems, columnIndex) => (
                <div
                  key={columnIndex}
                  className="home-entry-inspiration__column"
                >
                  {columnItems.map((item) => (
                    <InspirationCard
                      key={item.id}
                      item={item}
                      onOpen={handleOpenInspirationDetail}
                    />
                  ))}
                </div>
              ))}
            </div>
            {hasMore ? (
              <div
                ref={sentinelRef}
                className="home-entry-inspiration__load-more"
                aria-hidden
              />
            ) : null}
            {loadingMore ? (
              <p
                className="home-entry-inspiration__load-more-status"
                aria-live="polite"
              >
                加载更多…
              </p>
            ) : null}
          </>
        )}
      </div>
    </InspirationSection>
  );
};
