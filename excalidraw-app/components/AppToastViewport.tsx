import { Toast } from "@excalidraw/excalidraw/components/Toast";
import "@excalidraw/excalidraw/components/Toast.scss";
import clsx from "clsx";
import React from "react";

import type { AppToastPayload } from "../lib/app/appToast";

type AppToastViewportProps = {
  toast: AppToastPayload | null;
  onClose: () => void;
  /** 宿主层样式（如首页顶栏下方定位） */
  hostClassName?: string;
};

/** 非画布路由复用 Excalidraw Toast 样式；需包在 `.excalidraw` 下以匹配 SCSS 作用域 */
export const AppToastViewport: React.FC<AppToastViewportProps> = ({
  toast,
  onClose,
  hostClassName,
}) => {
  if (!toast) {
    return null;
  }

  return (
    <div
      className={clsx("excalidraw", "app-toast-host", hostClassName)}
      aria-live="polite"
    >
      <div className="toast-viewport">
        <Toast
          message={toast.message}
          variant={toast.variant}
          duration={toast.duration}
          closable
          onClose={onClose}
        />
      </div>
    </div>
  );
};
