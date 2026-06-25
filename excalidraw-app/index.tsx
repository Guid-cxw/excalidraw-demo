import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";

import "../excalidraw-app/sentry";

import Bootstrap from "./Bootstrap";
import { loadAppUserBalanceOnStartup } from "./lib/app/appUser";
import { loadHbTemplateDictionariesOnStartup } from "./lib/app/hbTemplateDictionaries";

window.__EXCALIDRAW_SHA__ = import.meta.env.VITE_APP_GIT_SHA;

void loadHbTemplateDictionariesOnStartup();
void loadAppUserBalanceOnStartup();
const rootElement = document.getElementById("root")!;
const root = createRoot(rootElement);
registerSW();
root.render(
  <StrictMode>
    <Bootstrap />
  </StrictMode>,
);
