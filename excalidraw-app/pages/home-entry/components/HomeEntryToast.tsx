import React, { useCallback, useEffect, useState } from "react";

import { AppToastViewport } from "../../../components/AppToastViewport";
import {
  registerHomeAppToastListener,
  type AppToastPayload,
} from "../../../lib/app/appToast";

export const HomeEntryToast: React.FC = () => {
  const [toast, setToast] = useState<AppToastPayload | null>(null);

  useEffect(() => {
    registerHomeAppToastListener(setToast);
    return () => registerHomeAppToastListener(null);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  return (
    <AppToastViewport
      toast={toast}
      onClose={dismissToast}
      hostClassName="home-entry__toast-host"
    />
  );
};
