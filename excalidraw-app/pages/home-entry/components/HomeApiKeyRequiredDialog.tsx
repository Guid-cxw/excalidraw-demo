import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { requestOpenAppV1ApiKeyConfig } from "../../../lib/app/appClientUtils";
import { HOME_API_KEY_REQUIRED_DIALOG_OPEN_EVENT } from "../../../lib";

export const HomeApiKeyRequiredDialog: React.FC = () => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const closeDialog = useCallback(() => {
    setOpen(false);
  }, []);

  const openDialog = useCallback(() => {
    setOpen(true);
  }, []);

  const onGoConfigure = useCallback(() => {
    closeDialog();
    requestOpenAppV1ApiKeyConfig();
  }, [closeDialog]);

  useEffect(() => {
    const onRequestOpen = () => openDialog();
    window.addEventListener(HOME_API_KEY_REQUIRED_DIALOG_OPEN_EVENT, onRequestOpen);
    return () => {
      window.removeEventListener(
        HOME_API_KEY_REQUIRED_DIALOG_OPEN_EVENT,
        onRequestOpen,
      );
    };
  }, [openDialog]);

  useEffect(() => {
    if (!open) {
      return;
    }
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDialog();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeDialog, open]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div className="home-entry-api-key-required-dialog" role="presentation">
      <button
        type="button"
        className="home-entry-api-key-required-dialog__backdrop"
        aria-label="关闭"
        onClick={closeDialog}
      />
      <div
        className="home-entry-api-key-required-dialog__panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="home-entry-api-key-required-dialog-title"
        aria-describedby="home-entry-api-key-required-dialog-desc"
      >
        <h3
          id="home-entry-api-key-required-dialog-title"
          className="home-entry-api-key-required-dialog__title"
        >
          需要配置 API Key
        </h3>
        <p
          id="home-entry-api-key-required-dialog-desc"
          className="home-entry-api-key-required-dialog__desc"
        >
          使用此功能前，请先在个人中心配置 API Key。
        </p>
        <div className="home-entry-api-key-required-dialog__actions">
          <button
            ref={cancelRef}
            type="button"
            className="home-entry-api-key-required-dialog__btn home-entry-api-key-required-dialog__btn--cancel"
            onClick={closeDialog}
          >
            取消
          </button>
          <button
            type="button"
            className="home-entry-api-key-required-dialog__btn home-entry-api-key-required-dialog__btn--primary"
            onClick={onGoConfigure}
          >
            去配置
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
