import {
  MainMenu,
  useExcalidrawAPI,
  useI18n,
} from "@excalidraw/excalidraw/index";
import { ImageIcon } from "@excalidraw/excalidraw/components/icons";
import React from "react";

import type { Theme } from "@excalidraw/element/types";

import { redirectToHomeEntry } from "../lib/home-entry/homeEntryNav";
import { organizeCanvasElementsByMediaType } from "../lib/app/canvasOrganizeElements";

// import {
//   loginIcon,
//   ExcalLogo,
//   eyeIcon,
// } from "@excalidraw/excalidraw/components/icons";

// import { isDevEnv } from "@excalidraw/common";

import { CanvasOrganizeIcon, HomeNavIcon } from "./icons";

// import { LanguageList } from "../app-language/LanguageList";
// import { isExcalidrawPlusSignedUser } from "../app_constants";

// import { saveDebugState } from "./DebugCanvas";

const AppMainMenuOrganizeItem = () => {
  const excalidrawAPI = useExcalidrawAPI();

  return (
    <MainMenu.Item
      icon={<CanvasOrganizeIcon size={16} />}
      onSelect={() => {
        if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
          return;
        }
        const { arrangedCount } =
          organizeCanvasElementsByMediaType(excalidrawAPI);
        if (arrangedCount === 0) {
          excalidrawAPI.setToast({
            message: "没有可整理的画布内容",
            variant: "warning",
            closable: true,
          });
        }
      }}
      data-testid="canvas-organize-button"
      aria-label="优化布局"
    >
      优化布局
    </MainMenu.Item>
  );
};

const AppMainMenuImportItem = () => {
  const { t } = useI18n();
  const excalidrawAPI = useExcalidrawAPI();

  return (
    <MainMenu.Item
      icon={ImageIcon}
      onSelect={() => excalidrawAPI?.setActiveTool({ type: "image" })}
      data-testid="import-image-button"
      aria-label={t("buttons.import")}
    >
      {t("buttons.import")}
    </MainMenu.Item>
  );
};

export const AppMainMenu: React.FC<{
  onCollabDialogOpen: () => any;
  isCollaborating: boolean;
  isCollabEnabled: boolean;
  theme: Theme | "system";
  refresh: () => void;
}> = React.memo((props) => {
  return (
    <MainMenu>
      <MainMenu.Item
        icon={<HomeNavIcon size={16} />}
        onSelect={() => redirectToHomeEntry()}
        data-testid="app-home-entry"
      >
        返回首页
      </MainMenu.Item>
      <MainMenu.Separator />
      {/* <MainMenu.DefaultItems.LoadScene /> */}
      <AppMainMenuImportItem />
      <MainMenu.DefaultItems.SaveToActiveFile />
      {/* <MainMenu.DefaultItems.Export /> */}
      <MainMenu.DefaultItems.SaveAsImage />
      {/* {props.isCollabEnabled && (
        <MainMenu.DefaultItems.LiveCollaborationTrigger
          isCollaborating={props.isCollaborating}
          onSelect={() => props.onCollabDialogOpen()}
        />
      )} */}
      {/* <MainMenu.DefaultItems.CommandPalette className="highlighted" /> */}
      <MainMenu.DefaultItems.SearchMenu />
      <MainMenu.DefaultItems.Help />
      <AppMainMenuOrganizeItem />
      {/* <MainMenu.DefaultItems.ClearCanvas /> */}
      {/* <MainMenu.Separator />
      <MainMenu.ItemLink
        icon={ExcalLogo}
        href={`${
          import.meta.env.VITE_APP_PLUS_LP
        }/plus?utm_source=excalidraw&utm_medium=app&utm_content=hamburger`}
        className=""
      >
        Excalidraw+
      </MainMenu.ItemLink>
      <MainMenu.DefaultItems.Socials />
      <MainMenu.ItemLink
        icon={loginIcon}
        href={`${import.meta.env.VITE_APP_PLUS_APP}${
          isExcalidrawPlusSignedUser ? "" : "/sign-up"
        }?utm_source=signin&utm_medium=app&utm_content=hamburger`}
        className="highlighted"
      >
        {isExcalidrawPlusSignedUser ? "Sign in" : "Sign up"}
      </MainMenu.ItemLink>
      {isDevEnv() && (
        <MainMenu.Item
          icon={eyeIcon}
          onSelect={() => {
            if (window.visualDebug) {
              delete window.visualDebug;
              saveDebugState({ enabled: false });
            } else {
              window.visualDebug = { data: [] };
              saveDebugState({ enabled: true });
            }
            props?.refresh();
          }}
        >
          Visual Debug
        </MainMenu.Item>
      )} */}
      <MainMenu.Separator />
      <MainMenu.DefaultItems.Preferences />
      <MainMenu.DefaultItems.ToggleTheme allowSystemTheme theme={props.theme} />
      {/* <MainMenu.ItemCustom>
        <LanguageList style={{ width: "100%" }} />
      </MainMenu.ItemCustom> */}
      <MainMenu.DefaultItems.ChangeCanvasBackground />
    </MainMenu>
  );
});
