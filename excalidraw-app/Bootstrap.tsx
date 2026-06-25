import React from "react";

import { AppRoutes } from "./AppRoutes";
import { ExcalidrawPlusIframeExport } from "./ExcalidrawPlusIframeExport";
import { TopErrorBoundary } from "./components/TopErrorBoundary";

const Bootstrap = () => {
  const isCloudExportWindow =
    window.location.pathname === "/excalidraw-plus-export";
  if (isCloudExportWindow) {
    return <ExcalidrawPlusIframeExport />;
  }

  return (
    <TopErrorBoundary>
      <AppRoutes />
    </TopErrorBoundary>
  );
};

export default Bootstrap;
