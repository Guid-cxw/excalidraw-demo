import { useCallback, useState } from "react";

import { formatV1RequestError } from "../../../api/v1";
import {
  isAppUserLoggedIn,
  requestOpenHomeLoginDialog,
  setInspirationItemFavoriteState,
  showAppToast,
  toggleHomeInspirationFavorite,
} from "../../../lib";

type UseHomeInspirationFavoriteToggleOptions = {
  onFavoriteChange?: (isFavorited: boolean) => void;
};

export function useHomeInspirationFavoriteToggle(
  configId: string,
  isFavorited: boolean,
  options: UseHomeInspirationFavoriteToggleOptions = {},
) {
  const { onFavoriteChange } = options;
  const [pending, setPending] = useState(false);

  const toggleFavorite = useCallback(async () => {
    if (!configId || pending) {
      return;
    }
    if (!isAppUserLoggedIn()) {
      requestOpenHomeLoginDialog();
      return;
    }

    const nextFavorited = !isFavorited;
    setInspirationItemFavoriteState(configId, nextFavorited);
    onFavoriteChange?.(nextFavorited);
    setPending(true);
    try {
      await toggleHomeInspirationFavorite(configId, nextFavorited);
    } catch (error) {
      setInspirationItemFavoriteState(configId, !nextFavorited);
      onFavoriteChange?.(!nextFavorited);
      showAppToast(
        formatV1RequestError(error, "收藏操作失败，请稍后重试"),
        "error",
      );
    } finally {
      setPending(false);
    }
  }, [configId, isFavorited, onFavoriteChange, pending]);

  return { toggleFavorite, favoritePending: pending };
}
