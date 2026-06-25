import React from "react";

import { HomeApiKeyConfigDialog } from "./components/HomeApiKeyConfigDialog";
import { HomeApiKeyRequiredDialog } from "./components/HomeApiKeyRequiredDialog";
import { HomeLoginDialog } from "./components/HomeLoginDialog";
import { HomeCreditsDetailDialog } from "./components/HomeCreditsDetailDialog";
import { HomeEntryHeader } from "./components/HomeEntryHeader";
import { HomePromoBanner } from "./components/HomePromoBanner";
import { HomeEntrySidebar } from "./components/HomeEntrySidebar";
import { HomeEntryToast } from "./components/HomeEntryToast";
import { useHomeEntryDocumentScroll } from "./hooks/useHomeEntryDocumentScroll";

type HomeEntryLayoutProps = {
  children: React.ReactNode;
  /** 无 Hero 的子页（如项目列表）使用更紧凑的顶部留白 */
  compactTop?: boolean;
};

export const HomeEntryLayout: React.FC<HomeEntryLayoutProps> = ({
  children,
  compactTop = false,
}) => {
  useHomeEntryDocumentScroll();

  return (
    <div
      className={
        compactTop ? "home-entry home-entry--compact-top" : "home-entry"
      }
    >
      <HomeApiKeyConfigDialog />
      <HomeApiKeyRequiredDialog />
      <HomeLoginDialog />
      <HomeCreditsDetailDialog />
      <HomeEntryToast />
      <HomePromoBanner />
      <HomeEntryHeader />
      <HomeEntrySidebar />
      <div className="home-entry__content">
        <div className="home-entry__shell">
          <main className="home-entry__main">{children}</main>
        </div>
      </div>
    </div>
  );
};
