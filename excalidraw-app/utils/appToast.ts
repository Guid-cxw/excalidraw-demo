import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import {
  inferToastVariant,
  type ToastVariant,
} from "@excalidraw/excalidraw/components/toastUtils";

type PendingToast = {
  message: string;
  variant: ToastVariant;
};

let toastApi: ExcalidrawImperativeAPI | null = null;
let pendingToast: PendingToast | null = null;

export function registerAppToastApi(
  api: ExcalidrawImperativeAPI | null | undefined,
): void {
  toastApi = api && !api.isDestroyed ? api : null;
  if (toastApi && pendingToast) {
    toastApi.setToast({
      message: pendingToast.message,
      variant: pendingToast.variant,
      closable: true,
    });
    pendingToast = null;
  }
}

export function showAppToast(
  message: string,
  variant?: ToastVariant,
): void {
  const resolvedVariant = variant ?? inferToastVariant(message);
  const payload = {
    message,
    variant: resolvedVariant,
    closable: true,
  } as const;

  if (toastApi && !toastApi.isDestroyed) {
    toastApi.setToast(payload);
    return;
  }

  pendingToast = { message, variant: resolvedVariant };
}
