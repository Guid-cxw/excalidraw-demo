import React, { useEffect } from "react";

import { clearHomePendingPrompt, loadHomeInspirationItems } from "../../lib";

import { HomeEntryLayout } from "./HomeEntryLayout";
import { HomeHeroSearch } from "./components/HomeHeroSearch";
import { HomeQuickTags } from "./components/HomeQuickTags";
import { HomeRecentProjects } from "./components/HomeRecentProjects";
import { HomeInspirationGallery } from "./components/HomeInspirationGallery";

export const HomeEntryPage: React.FC = () => {
  useEffect(() => {
    clearHomePendingPrompt();
  }, []);

  useEffect(() => {
    void loadHomeInspirationItems();
  }, []);

  return (
    <HomeEntryLayout>
      <div className="home-entry-hero-block">
        <HomeHeroSearch />
        <HomeQuickTags />
      </div>
      <HomeRecentProjects />
      <HomeInspirationGallery />
    </HomeEntryLayout>
  );
};
