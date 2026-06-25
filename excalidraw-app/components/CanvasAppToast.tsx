import React, { useCallback, useEffect, useState } from "react";

import {
  registerCanvasAppToastListener,
  type AppToastPayload,
} from "../lib/app/appToast";

import { AppToastViewport } from "./AppToastViewport";

import "./CanvasAppToast.scss";

/** 画布路由专用 Toast 层（在 Excalidraw 外部，避免 scene 初始化覆盖 appState.toast） */
export const CanvasAppToast: React.FC = () => {
  const [toast, setToast] = useState<AppToastPayload | null>(null);

  useEffect(() => {
    registerCanvasAppToastListener(setToast);
    return () => registerCanvasAppToastListener(null);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  return (
    <AppToastViewport
      toast={toast}
      onClose={dismissToast}
      hostClassName="canvas-app-toast-host"
    />
  );
};
