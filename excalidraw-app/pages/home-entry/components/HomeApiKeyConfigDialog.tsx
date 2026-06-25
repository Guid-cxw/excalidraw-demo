import clsx from "clsx";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  bindHbUserApiKey,
  formatV1RequestError,
  getHbUserQingfengSsoRedirect,
} from "../../../api/v1";
import { HomeApiKeyVisibilityIcon } from "../../../components/icons";
import {
  APP_V1_API_KEY_CONFIG_OPEN_EVENT,
  isMaskedAppV1ApiKey,
  maskAppV1ApiKeyForLocalStorage,
  readAppV1ApiKeyFromLocalStorage,
  writeAppV1ApiKeyToLocalStorage,
} from "../../../lib/app/appClientUtils";
import { showAppToast } from "../../../lib/app/appToast";
import {
  isAppUserLoggedIn,
  setAppV1UserBalanceInSession,
} from "../../../lib/app/appUser";

const API_KEY_EMPTY_ERROR = "API Key 不能为空，请填写后再保存";
const API_KEY_MASKED_ERROR = "请输入新的 API Key，不能使用脱敏展示值";
const API_KEY_BIND_SUCCESS_MESSAGE = "绑定成功";

/** 首页 API Key 配置弹窗；由 `requestOpenAppV1ApiKeyConfig()` 手动触发打开 */
export const HomeApiKeyConfigDialog: React.FC = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saveError, setSaveError] = useState("");
  const [showKeyPlain, setShowKeyPlain] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isKeyRedirectLoading, setIsKeyRedirectLoading] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);

  const closeDialog = useCallback(() => {
    setOpen(false);
  }, []);

  const resetFormState = useCallback(() => {
    setSaveError("");
    setShowKeyPlain(false);
  }, []);

  const openDialog = useCallback(() => {
    const stored = readAppV1ApiKeyFromLocalStorage().trim();
    setDraft(stored);
    setIsEditMode(!stored);
    resetFormState();
    setOpen(true);
  }, [resetFormState]);

  const startChangeApiKey = useCallback(() => {
    setDraft("");
    resetFormState();
    setIsEditMode(true);
  }, [resetFormState]);

  const onSave = useCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setSaveError(API_KEY_EMPTY_ERROR);
      return;
    }
    if (isMaskedAppV1ApiKey(trimmed)) {
      setSaveError(API_KEY_MASKED_ERROR);
      return;
    }
    if (!isAppUserLoggedIn()) {
      setSaveError("请先登录后再绑定 API Key");
      return;
    }
    if (isSaving) {
      return;
    }

    setSaveError("");
    setIsSaving(true);
    try {
      const result = await bindHbUserApiKey(trimmed);
      const masked = maskAppV1ApiKeyForLocalStorage(trimmed);
      writeAppV1ApiKeyToLocalStorage(masked);
      setAppV1UserBalanceInSession({
        balancePoints: result.balancePoints,
        balanceAmount: result.balanceAmount,
      });
      showAppToast(API_KEY_BIND_SUCCESS_MESSAGE, "success");
      closeDialog();
    } catch (error) {
      const message = formatV1RequestError(error, "绑定失败，请稍后重试");
      setSaveError(message);
      showAppToast(message, "error");
    } finally {
      setIsSaving(false);
    }
  }, [closeDialog, draft, isSaving]);

  const onGetApiKey = useCallback(async () => {
    if (isKeyRedirectLoading) {
      return;
    }

    setSaveError("");
    setIsKeyRedirectLoading(true);
    try {
      const { redirectUrl } = await getHbUserQingfengSsoRedirect("api_key");
      window.open(redirectUrl, "_blank", "noopener noreferrer");
    } catch (error) {
      const message = formatV1RequestError(
        error,
        "获取 API Key 跳转地址失败，请稍后重试",
      );
      setSaveError(message);
      showAppToast(message, "error");
    } finally {
      setIsKeyRedirectLoading(false);
    }
  }, [isKeyRedirectLoading]);

  useEffect(() => {
    const onRequestOpen = () => openDialog();
    window.addEventListener(APP_V1_API_KEY_CONFIG_OPEN_EVENT, onRequestOpen);
    return () => {
      window.removeEventListener(
        APP_V1_API_KEY_CONFIG_OPEN_EVENT,
        onRequestOpen,
      );
    };
  }, [openDialog]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving && !isKeyRedirectLoading) {
        closeDialog();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeDialog, isKeyRedirectLoading, isSaving, open]);

  useEffect(() => {
    if (!open || !isEditMode) {
      return;
    }
    inputRef.current?.focus();
  }, [isEditMode, open]);

  const isBusy = isSaving || isKeyRedirectLoading;
  const isViewMode = !isEditMode;

  if (!open) {
    return null;
  }

  return createPortal(
    <div className="home-entry-api-key-dialog" role="presentation">
      <button
        type="button"
        className="home-entry-api-key-dialog__backdrop"
        aria-label="关闭"
        disabled={isBusy}
        onClick={closeDialog}
      />
      <div
        className="home-entry-api-key-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-entry-api-key-dialog-title"
      >
        <div className="home-entry-api-key-dialog__header">
          <h2
            id="home-entry-api-key-dialog-title"
            className="home-entry-api-key-dialog__title"
          >
            配置 API Key
          </h2>
          <button
            type="button"
            className="home-entry-api-key-dialog__get-key"
            disabled={isBusy}
            onClick={() => void onGetApiKey()}
          >
            {isKeyRedirectLoading ? "获取中..." : "获取key?"}
          </button>
        </div>
        <form
          className="home-entry-api-key-dialog__form"
          onSubmit={(event) => {
            event.preventDefault();
            if (isEditMode) {
              void onSave();
            }
          }}
        >
          <div className="home-entry-api-key-dialog__input-wrap">
            <input
              ref={inputRef}
              className={clsx(
                "home-entry-api-key-dialog__input",
                saveError && "home-entry-api-key-dialog__input--invalid",
                isViewMode && "home-entry-api-key-dialog__input--readonly",
              )}
              type={isViewMode || showKeyPlain ? "text" : "password"}
              value={draft}
              readOnly={isViewMode}
              disabled={isBusy}
              onChange={(event) => {
                setDraft(event.target.value);
                if (saveError) {
                  setSaveError("");
                }
              }}
              placeholder="粘贴或输入 API Key"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={saveError ? true : undefined}
              aria-describedby={
                saveError ? "home-entry-api-key-dialog-error" : undefined
              }
            />
            {!isViewMode ? (
              <button
                type="button"
                className="home-entry-api-key-dialog__toggle-visibility"
                title={showKeyPlain ? "隐藏" : "显示"}
                aria-label={showKeyPlain ? "隐藏 API Key" : "显示 API Key"}
                disabled={isBusy}
                onClick={() => setShowKeyPlain((value) => !value)}
              >
                <HomeApiKeyVisibilityIcon visible={showKeyPlain} />
              </button>
            ) : null}
          </div>
          <div className="home-entry-api-key-dialog__error-slot">
            <p
              id="home-entry-api-key-dialog-error"
              className={clsx(
                "home-entry-api-key-dialog__error",
                !saveError && "home-entry-api-key-dialog__error--hidden",
              )}
              role={saveError ? "alert" : undefined}
              aria-hidden={saveError ? undefined : true}
            >
              {saveError || "\u00a0"}
            </p>
          </div>
          <div className="home-entry-api-key-dialog__actions">
            <button
              type="button"
              className="home-entry-api-key-dialog__btn home-entry-api-key-dialog__btn--cancel"
              disabled={isBusy}
              onClick={closeDialog}
            >
              取消
            </button>
            <button
              type="button"
              className="home-entry-api-key-dialog__btn home-entry-api-key-dialog__btn--primary"
              disabled={isBusy}
              hidden={!isViewMode}
              onClick={startChangeApiKey}
            >
              变更
            </button>
            <button
              type="button"
              className="home-entry-api-key-dialog__btn home-entry-api-key-dialog__btn--primary"
              disabled={isBusy}
              hidden={isViewMode}
              onClick={() => void onSave()}
            >
              {isSaving ? "保存中..." : "保存"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
