import { useCallback, useRef, useState } from "react";

import {
  fetchHbConfigDetail,
  formatV1RequestError,
  type HbConfigDetailData,
  type HbConfigListItem,
} from "../../../api/v1";
import { isAbortError } from "../../../lib/design-assistant/designAssistantUtils";
import { reportHomeInspirationClick } from "../../../lib/home-entry/homeInspiration";

export type InspirationDetailSession = {
  configId: string;
  fallbackTitle?: string;
  loading: boolean;
  detail: HbConfigDetailData | null;
  error: string | null;
};

export function useHomeInspirationDetailOpen() {
  const [session, setSession] = useState<InspirationDetailSession | null>(
    null,
  );
  const abortRef = useRef<AbortController | null>(null);

  const close = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSession(null);
  }, []);

  const patchDetailFavorite = useCallback((isFavorited: boolean) => {
    setSession((prev) => {
      if (!prev?.detail) {
        return prev;
      }
      return {
        ...prev,
        detail: { ...prev.detail, is_favorited: isFavorited },
      };
    });
  }, []);

  const open = useCallback((item: HbConfigListItem) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const configId = item.id;

    setSession({
      configId,
      fallbackTitle: item.mbmc ?? undefined,
      loading: true,
      detail: null,
      error: null,
    });

    void reportHomeInspirationClick(configId);
    void (async () => {
      try {
        const data = await fetchHbConfigDetail(
          { id: configId },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) {
          return;
        }
        setSession((prev) =>
          prev?.configId === configId
            ? { ...prev, loading: false, detail: data, error: null }
            : prev,
        );
      } catch (error) {
        if (isAbortError(error) || controller.signal.aborted) {
          return;
        }
        console.error("[hb/config/detail]", error);
        setSession((prev) =>
          prev?.configId === configId
            ? {
                ...prev,
                loading: false,
                detail: null,
                error: formatV1RequestError(error, "灵感详情加载失败"),
              }
            : prev,
        );
      }
    })();
  }, []);

  return { session, open, close, patchDetailFavorite };
}
