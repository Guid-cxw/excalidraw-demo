import clsx from "clsx";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  HomeFolderIcon,
  HomeNavIcon,
  HomePlusIcon,
  HomeUserIcon,
} from "../../../components/icons";
import {
  APP_USER_SESSION_CHANGED_EVENT,
  HOME_ENTRY_ROUTES,
  ensureHomeUserLoggedInOrPrompt,
  isAppUserLoggedIn,
} from "../../../lib";

import { useCreateHbProject } from "../hooks/useCreateHbProject";

import { HomeEntryTooltip } from "./HomeEntryTooltip";
import { HomeUserCenterPopover } from "./HomeUserCenterPopover";

export const HomeEntrySidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname.endsWith(HOME_ENTRY_ROUTES.home);
  const isItems = location.pathname.endsWith(HOME_ENTRY_ROUTES.items);
  const { createProject, isCreating } = useCreateHbProject();
  const userAnchorRef = useRef<HTMLDivElement>(null);
  const userPanelRef = useRef<HTMLDivElement>(null);
  const [userCenterOpen, setUserCenterOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(() => isAppUserLoggedIn());

  useEffect(() => {
    const syncLoginState = () => {
      setIsLoggedIn(isAppUserLoggedIn());
    };
    window.addEventListener(APP_USER_SESSION_CHANGED_EVENT, syncLoginState);
    return () => {
      window.removeEventListener(
        APP_USER_SESSION_CHANGED_EVENT,
        syncLoginState,
      );
    };
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      setUserCenterOpen(false);
    }
  }, [isLoggedIn]);

  const onUserCenterClick = useCallback(() => {
    if (!ensureHomeUserLoggedInOrPrompt()) {
      return;
    }
    setUserCenterOpen((value) => !value);
  }, []);

  const onItemsClick = useCallback(() => {
    if (!ensureHomeUserLoggedInOrPrompt()) {
      return;
    }
    navigate(HOME_ENTRY_ROUTES.items);
  }, [navigate]);

  const closeUserCenter = useCallback(() => {
    setUserCenterOpen(false);
  }, []);

  return (
    <aside className="home-entry-sidebar" aria-label="主导航">
      <HomeEntryTooltip label="新建项目" hoverOnly>
        <button
          type="button"
          className="home-entry-sidebar__create"
          aria-label="新建项目"
          disabled={isCreating}
          onClick={() => void createProject()}
        >
          <span className="home-entry-sidebar__create-inner" aria-hidden>
            <HomePlusIcon size={20} />
          </span>
        </button>
      </HomeEntryTooltip>

      <nav className="home-entry-sidebar__nav" aria-label="页面导航">
        <HomeEntryTooltip label="首页" hoverOnly>
          <button
            type="button"
            className={clsx(
              "home-entry-sidebar__btn",
              isHome && "home-entry-sidebar__btn--active",
            )}
            aria-label="首页"
            aria-current={isHome ? "page" : undefined}
            onClick={() => navigate(HOME_ENTRY_ROUTES.home)}
          >
            <HomeNavIcon size={20} />
          </button>
        </HomeEntryTooltip>
        <HomeEntryTooltip label="项目" hoverOnly>
          <button
            type="button"
            className={clsx(
              "home-entry-sidebar__btn",
              isItems && "home-entry-sidebar__btn--active",
            )}
            aria-label="项目"
            aria-current={isItems ? "page" : undefined}
            onClick={onItemsClick}
          >
            <HomeFolderIcon size={20} />
          </button>
        </HomeEntryTooltip>
        <div ref={userAnchorRef} className="home-entry-sidebar__user-anchor">
          <HomeEntryTooltip label="个人中心" hoverOnly hidden={userCenterOpen}>
            <button
              type="button"
              className={clsx(
                "home-entry-sidebar__btn",
                userCenterOpen && "home-entry-sidebar__btn--active",
              )}
              aria-label="个人中心"
              aria-expanded={isLoggedIn ? userCenterOpen : undefined}
              aria-haspopup={isLoggedIn ? "dialog" : undefined}
              onClick={onUserCenterClick}
            >
              <HomeUserIcon size={20} />
            </button>
          </HomeEntryTooltip>
          <HomeUserCenterPopover
            open={userCenterOpen}
            anchorRef={userAnchorRef}
            panelRef={userPanelRef}
            onClose={closeUserCenter}
          />
        </div>
      </nav>
    </aside>
  );
};
