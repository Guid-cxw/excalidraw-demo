import { ExcalidrawAPIProvider } from "@excalidraw/excalidraw";
import { useLayoutEffect } from "react";

import { ExcalidrawWrapper } from "./App";
import { CanvasAppToast } from "./components/CanvasAppToast";
import { Provider, appJotaiStore } from "./app-jotai";
import { isAppV1ApiKeyConfigured } from "./lib/app/appClientUtils";
import { isAppUserLoggedIn } from "./lib/app/appUser";
import { useCanvasConversationGeneratingGuard } from "./lib/design-assistant";
import { redirectToHomeEntry } from "./lib/home-entry/homeEntryNav";

const ExcalidrawCanvasRoute = () => {
  const isLoggedIn = isAppUserLoggedIn();
  const hasApiKey = isAppV1ApiKeyConfigured();
  const canAccessCanvas = isLoggedIn && hasApiKey;

  useCanvasConversationGeneratingGuard();

  useLayoutEffect(() => {
    if (!canAccessCanvas) {
      redirectToHomeEntry({ force: true });
    }
  }, [canAccessCanvas]);

  if (!canAccessCanvas) {
    return null;
  }

  return (
    <Provider store={appJotaiStore}>
      <ExcalidrawAPIProvider>
        <CanvasAppToast />
        <ExcalidrawWrapper />
      </ExcalidrawAPIProvider>
    </Provider>
  );
};

export default ExcalidrawCanvasRoute;
