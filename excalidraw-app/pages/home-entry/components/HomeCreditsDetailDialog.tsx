import clsx from "clsx";
import React, { useCallback, useEffect, useRef, useState } from "react";

import { HomeCreditsDetailCloseIcon } from "../../../components/icons/homeEntryIcons";
import { useCloseOnPointerDownOutside } from "../../../components/composer/useCloseOnPointerDownOutside";
import {
  CREDITS_DETAIL_EMPTY_MESSAGE,
  CREDITS_DETAIL_FILTER_OPTIONS,
  formatCreditsDetailDelta,
  getCreditsDetailChangeKindLabel,
  getCreditsDetailFilterLabel,
  getCreditsDetailResultStatusLabel,
  HOME_CREDITS_DETAIL_DIALOG_OPEN_EVENT,
  shouldShowCreditsDetailEndFooter,
} from "../../../lib";

import { useHomeCreditsDetailList } from "../hooks/useHomeCreditsDetailList";

import type { CreditsDetailFilter, CreditsDetailRecord } from "../../../lib";

const HomeCreditsDetailChevronIcon: React.FC<{ open: boolean }> = ({
  open,
}) => (
  <svg width={12} height={12} viewBox="0 0 12 12" fill="none" aria-hidden>
    <path
      d="M3 4.5L6 7.5L9 4.5"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        transform: open ? "rotate(180deg)" : undefined,
        transformOrigin: "center",
        transition: "transform 0.15s",
      }}
    />
  </svg>
);

const HomeCreditsDetailRow: React.FC<{
  record: CreditsDetailRecord;
  striped: boolean;
}> = ({ record, striped }) => (
  <li
    className={clsx(
      "home-entry-credits-detail-dialog__row",
      striped && "home-entry-credits-detail-dialog__row--alt",
    )}
  >
    <span
      className="home-entry-credits-detail-dialog__cell home-entry-credits-detail-dialog__cell--detail"
      title={record.detail}
    >
      {record.detail}
    </span>
    <span className="home-entry-credits-detail-dialog__cell home-entry-credits-detail-dialog__cell--status">
      {getCreditsDetailChangeKindLabel(record.changeKind)}
    </span>
    <span className="home-entry-credits-detail-dialog__cell home-entry-credits-detail-dialog__cell--date">
      {record.occurredAt}
    </span>
    <span className="home-entry-credits-detail-dialog__cell home-entry-credits-detail-dialog__cell--result">
      <span
        className={clsx(
          "home-entry-credits-detail-dialog__result-text",
          `home-entry-credits-detail-dialog__result-text--${record.resultStatus}`,
        )}
      >
        {getCreditsDetailResultStatusLabel(record.resultStatus)}
      </span>
    </span>
    <span className="home-entry-credits-detail-dialog__cell home-entry-credits-detail-dialog__cell--delta">
      <span className="home-entry-credits-detail-dialog__delta-inner">
        {formatCreditsDetailDelta(record.delta)}
      </span>
    </span>
  </li>
);

/** 积分明细表格弹窗 */
export const HomeCreditsDetailDialog: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<CreditsDetailFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterAnchorRef = useRef<HTMLDivElement>(null);
  const filterPanelRef = useRef<HTMLUListElement>(null);

  const {
    records,
    loading,
    loadingMore,
    hasMore,
    bodyRef,
    sentinelRef,
    abortAndClear,
  } = useHomeCreditsDetailList(open, filter);

  const closeDialog = useCallback(() => {
    abortAndClear();
    setOpen(false);
    setFilterOpen(false);
  }, [abortAndClear]);

  const openDialog = useCallback(() => {
    setFilter("all");
    setFilterOpen(false);
    setOpen(true);
  }, []);

  const showInitialLoading = loading && records.length === 0;
  const showRecordList = records.length > 0;
  const showEmptyState = !loading && records.length === 0;
  const showEndFooter = shouldShowCreditsDetailEndFooter({
    loading,
    loadingMore,
    hasMore,
    recordsCount: records.length,
  });

  useEffect(() => {
    const onRequestOpen = () => openDialog();
    window.addEventListener(
      HOME_CREDITS_DETAIL_DIALOG_OPEN_EVENT,
      onRequestOpen,
    );
    return () => {
      window.removeEventListener(
        HOME_CREDITS_DETAIL_DIALOG_OPEN_EVENT,
        onRequestOpen,
      );
    };
  }, [openDialog]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDialog();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeDialog, open]);

  useCloseOnPointerDownOutside(
    filterOpen,
    filterAnchorRef,
    filterPanelRef,
    () => setFilterOpen(false),
  );

  if (!open) {
    return null;
  }

  return (
    <div className="home-entry-credits-detail-dialog" role="presentation">
      <button
        type="button"
        className="home-entry-credits-detail-dialog__backdrop"
        aria-label="关闭"
        onClick={closeDialog}
      />
      <div
        className="home-entry-credits-detail-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-entry-credits-detail-dialog-title"
      >
        <div className="home-entry-credits-detail-dialog__header">
          <h2
            id="home-entry-credits-detail-dialog-title"
            className="home-entry-credits-detail-dialog__title"
          >
            积分明细
          </h2>
          <button
            type="button"
            className="home-entry-credits-detail-dialog__close"
            aria-label="关闭"
            onClick={closeDialog}
          >
            <HomeCreditsDetailCloseIcon />
          </button>
        </div>

        <div className="home-entry-credits-detail-dialog__table">
          <div className="home-entry-credits-detail-dialog__head" role="row">
            <span className="home-entry-credits-detail-dialog__th home-entry-credits-detail-dialog__th--detail">
              明细
            </span>
            <div
              ref={filterAnchorRef}
              className="home-entry-credits-detail-dialog__th home-entry-credits-detail-dialog__th--status"
            >
              <button
                type="button"
                className="home-entry-credits-detail-dialog__filter-btn"
                aria-haspopup="listbox"
                aria-expanded={filterOpen}
                onClick={() => setFilterOpen((value) => !value)}
              >
                <span>{getCreditsDetailFilterLabel(filter)}</span>
                <HomeCreditsDetailChevronIcon open={filterOpen} />
              </button>
              {filterOpen ? (
                <ul
                  ref={filterPanelRef}
                  className="home-entry-credits-detail-dialog__filter-menu"
                  role="listbox"
                  aria-label="筛选积分类型"
                >
                  {CREDITS_DETAIL_FILTER_OPTIONS.map((option) => (
                    <li key={option.value} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={filter === option.value}
                        className={clsx(
                          "home-entry-credits-detail-dialog__filter-option",
                          filter === option.value &&
                            "home-entry-credits-detail-dialog__filter-option--active",
                        )}
                        onClick={() => {
                          if (option.value === filter) {
                            setFilterOpen(false);
                            return;
                          }
                          setFilter(option.value);
                          setFilterOpen(false);
                        }}
                      >
                        {option.label}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <span className="home-entry-credits-detail-dialog__th home-entry-credits-detail-dialog__th--date">
              日期
            </span>
            <span className="home-entry-credits-detail-dialog__th home-entry-credits-detail-dialog__th--result">
              状态
            </span>
            <span className="home-entry-credits-detail-dialog__th home-entry-credits-detail-dialog__th--delta">
              <span className="home-entry-credits-detail-dialog__delta-inner">
                积分消耗
              </span>
            </span>
          </div>

          <div ref={bodyRef} className="home-entry-credits-detail-dialog__body">
            {showInitialLoading ? (
              <p className="home-entry-credits-detail-dialog__empty">
                加载中...
              </p>
            ) : null}

            {showRecordList ? (
              <ul className="home-entry-credits-detail-dialog__rows">
                {records.map((record, index) => (
                  <HomeCreditsDetailRow
                    key={record.id}
                    record={record}
                    striped={index % 2 === 1}
                  />
                ))}
              </ul>
            ) : null}

            {showEmptyState ? (
              <p className="home-entry-credits-detail-dialog__empty">
                {CREDITS_DETAIL_EMPTY_MESSAGE}
              </p>
            ) : null}

            {hasMore && !showInitialLoading ? (
              <>
                <div
                  ref={sentinelRef}
                  className="home-entry-credits-detail-dialog__load-more"
                  aria-hidden
                />
                {loadingMore ? (
                  <p
                    className="home-entry-credits-detail-dialog__load-more-status"
                    aria-live="polite"
                  >
                    加载中...
                  </p>
                ) : null}
              </>
            ) : null}
          </div>

          {showEndFooter ? (
            <p className="home-entry-credits-detail-dialog__footer">
              暂无更多数据
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
};
