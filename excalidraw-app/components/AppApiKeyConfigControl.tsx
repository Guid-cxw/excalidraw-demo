import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import {
  createIcon,
  eyeClosedIcon,
  eyeIcon,
} from "@excalidraw/excalidraw/components/icons";
import clsx from "clsx";
import { useCallback, useEffect, useState, type FC } from "react";

import {
  APP_V1_API_KEY_CONFIG_OPEN_EVENT,
  isAppV1ApiKeyConfigured,
  readAppV1ApiKeyFromLocalStorage,
  writeAppV1ApiKeyToLocalStorage,
} from "../utils/appClientUtils";

import "./AppApiKeyConfigControl.scss";

/**
 * 秘钥：斜向经典钥匙（圆环 + 内孔 + 齿柄三锯齿 + 圆头）
 * 参照产品稿，右上为柄，向左下延伸
 */
const AppApiKeyIcon = createIcon(
  <g strokeWidth="1.25">
    <circle cx="13.9" cy="6.1" r="2.75" />
    <rect x="14.3" y="4.45" width="1.35" height="0.82" rx="0.32" />
    <path
      d="M11.95 8.05
         L4.58 15.52
         Q3.92 16.02 4.02 15.18
         L4.42 14.78
         L4.08 14.45
         L4.55 13.98
         L4.2 13.65
         L4.68 13.16
         L4.33 12.83
         L11.35 8.55
         L11.95 8.05"
    />
  </g>,
  {
    width: 20,
    height: 20,
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  },
);

let didAutoOpenApiKeyConfigOnLoad = false;

export type AppApiKeyConfigControlProps = {
  isMobile?: boolean;
};

export const AppApiKeyConfigControl: FC<AppApiKeyConfigControlProps> = ({
  isMobile = false,
}) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saveError, setSaveError] = useState("");
  /** 为 true 时明文显示 API Key */
  const [showKeyPlain, setShowKeyPlain] = useState(false);

  const openModal = useCallback(() => {
    setDraft(readAppV1ApiKeyFromLocalStorage());
    setSaveError("");
    setShowKeyPlain(false);
    setOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setOpen(false);
  }, []);

  const onSave = useCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setSaveError("API Key 不能为空，请填写后再保存");
      return;
    }
    setSaveError("");
    writeAppV1ApiKeyToLocalStorage(trimmed);
    setOpen(false);
  }, [draft]);

  useEffect(() => {
    if (didAutoOpenApiKeyConfigOnLoad || isAppV1ApiKeyConfigured()) {
      return;
    }
    didAutoOpenApiKeyConfigOnLoad = true;
    openModal();
  }, [openModal]);

  useEffect(() => {
    const onRequestOpen = () => {
      openModal();
    };
    window.addEventListener(APP_V1_API_KEY_CONFIG_OPEN_EVENT, onRequestOpen);
    return () => {
      window.removeEventListener(
        APP_V1_API_KEY_CONFIG_OPEN_EVENT,
        onRequestOpen,
      );
    };
  }, [openModal]);

  return (
    <>
      <button
        type="button"
        className={clsx(
          "dropdown-menu-button",
          "main-menu-trigger",
          "zen-mode-transition",
          isMobile && "dropdown-menu-button--mobile",
        )}
        title="配置 API Key"
        onClick={openModal}
        style={{ marginInlineStart: "0.375rem" }}
      >
        {AppApiKeyIcon}
      </button>
      {open && (
        <Dialog size="small" title={false} onCloseRequest={closeModal}>
          <div className="app-api-key-config-modal">
            <h2 id="dialog-title" className="Dialog__title">
              配置apikey
            </h2>
            <div className="app-api-key-config-modal__input-wrap">
              <input
                className={clsx(
                  "app-api-key-config-modal__input",
                  saveError && "app-api-key-config-modal__input--invalid",
                )}
                type={showKeyPlain ? "text" : "password"}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (saveError) {
                    setSaveError("");
                  }
                }}
                placeholder="粘贴或输入 API Key"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={saveError ? true : undefined}
                aria-describedby={
                  saveError ? "app-api-key-config-error" : undefined
                }
              />
              <button
                type="button"
                className="app-api-key-config-modal__toggle-visibility"
                title={showKeyPlain ? "隐藏" : "显示"}
                onClick={() => setShowKeyPlain((v) => !v)}
              >
                {showKeyPlain ? eyeClosedIcon : eyeIcon}
              </button>
            </div>
            <div className="app-api-key-config-modal__error-slot">
              <p
                id="app-api-key-config-error"
                className={clsx(
                  "app-api-key-config-modal__error",
                  !saveError && "app-api-key-config-modal__error--hidden",
                )}
                role={saveError ? "alert" : undefined}
                aria-hidden={saveError ? undefined : true}
              >
                {saveError || "\u00a0"}
              </p>
            </div>
            <div className="app-api-key-config-modal__actions">
              <FilledButton
                label="取消"
                variant="outlined"
                color="muted"
                onClick={closeModal}
              />
              <FilledButton label="保存" color="primary" onClick={onSave} />
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
};
