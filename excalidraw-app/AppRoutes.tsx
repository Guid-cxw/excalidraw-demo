import React, { Suspense, lazy } from "react";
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

const opensCanvasFromLocation = (search: string, hash: string) =>
  new URLSearchParams(search).has("project") ||
  new URLSearchParams(search).has("id") ||
  /^#(?:room|json|url)=/.test(hash);

/** `/qh/` 根路径：兼容旧链，带画布参数时重定向到 `/canvas` */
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
      <BrowserRouter basename="/qh" future={routerFutureFlags}>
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
