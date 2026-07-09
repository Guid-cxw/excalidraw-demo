import { Suspense, lazy } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import { Provider, appJotaiStore } from "./app-jotai";
import { HomeEntryPage } from "./pages/home-entry/HomeEntryPage";
import { HomeItemsPage } from "./pages/home-entry/HomeItemsPage";

import "./pages/home-entry/homeEntry.scss";

const ExcalidrawCanvasRoute = lazy(() => import("./ExcalidrawCanvasRoute"));

const routerFutureFlags = {
  v7_startTransition: true,
  v7_relativeSplatPath: true,
} as const;

const routerBasename = (() => {
  const baseUrl = import.meta.env.BASE_URL?.trim();

  if (!baseUrl || baseUrl === "/" || baseUrl === "." || baseUrl === "./") {
    return undefined;
  }

  let pathname = baseUrl;

  try {
    pathname = new URL(baseUrl).pathname;
  } catch {
    // BASE_URL is normally a pathname. Absolute URLs are handled above.
  }

  const normalizedPathname = pathname.startsWith("/")
    ? pathname
    : `/${pathname}`;
  const basename = normalizedPathname.replace(/\/+$/, "");

  return basename || undefined;
})();

const canvasLazy = (
  <Suspense
    fallback={
      <div className="home-entry-canvas-loading" role="status" aria-busy="true">
        加载画布…
      </div>
    }
  >
    <ExcalidrawCanvasRoute />
  </Suspense>
);

const opensCanvasFromLocation = (search: string, hash: string) => {
  const searchParams = new URLSearchParams(search);

  return searchParams.has("project") || /^#(?:room|json|url)=/.test(hash);
};

/** 根路径：带画布参数时重定向到 `/canvas`，否则进入首页。 */
const RootRedirectRoute = () => {
  const { search, hash } = useLocation();

  if (opensCanvasFromLocation(search, hash)) {
    return <Navigate to={`/canvas${search}${hash}`} replace />;
  }
  return <Navigate to="/home" replace />;
};

export const AppRoutes = () => {
  return (
    <Provider store={appJotaiStore}>
      <BrowserRouter basename={routerBasename} future={routerFutureFlags}>
        <Routes>
          <Route path="/home" element={<HomeEntryPage />} />
          <Route path="/items" element={<HomeItemsPage />} />
          <Route path="/canvas" element={canvasLazy} />
          <Route path="/" element={<RootRedirectRoute />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </BrowserRouter>
    </Provider>
  );
};
