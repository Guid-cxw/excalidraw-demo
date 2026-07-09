import {
  Excalidraw,
  // TTDDialogTrigger,
  CaptureUpdateAction,
  reconcileElements,
  ExcalidrawAPIProvider,
  useExcalidrawAPI,
} from "@excalidraw/excalidraw";
import { trackEvent } from "@excalidraw/excalidraw/analytics";
import { getDefaultAppState } from "@excalidraw/excalidraw/appState";
import {
  CommandPalette,
  DEFAULT_CATEGORIES,
} from "@excalidraw/excalidraw/components/CommandPalette/CommandPalette";
import { ErrorDialog } from "@excalidraw/excalidraw/components/ErrorDialog";
import { OverwriteConfirmDialog } from "@excalidraw/excalidraw/components/OverwriteConfirm/OverwriteConfirm";
import { openConfirmModal } from "@excalidraw/excalidraw/components/OverwriteConfirm/OverwriteConfirmState";
import { ShareableLinkDialog } from "@excalidraw/excalidraw/components/ShareableLinkDialog";
import Trans from "@excalidraw/excalidraw/components/Trans";
import {
  APP_NAME,
  EVENT,
  THEME,
  VERSION_TIMEOUT,
  debounce,
  getVersion,
  getFrame,
  isTestEnv,
  preventUnload,
  resolvablePromise,
  isRunningInIframe,
  isDevEnv,
  getFormFactor,
  MQ_MAX_MOBILE,
} from "@excalidraw/common";
import polyfill from "@excalidraw/excalidraw/polyfill";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";
import { t } from "@excalidraw/excalidraw/i18n";

import { isElementLink } from "@excalidraw/element";
import {
  bumpElementVersions,
  restoreAppState,
  restoreElements,
} from "@excalidraw/excalidraw/data/restore";
import { newElementWith } from "@excalidraw/element";
import { isInitializedImageElement } from "@excalidraw/element";
import {
  parseLibraryTokensFromUrl,
  useHandleLibrary,
} from "@excalidraw/excalidraw/data/library";

import { isQinghuiCanvasMdEmbeddableElement } from "@excalidraw/element";

import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type { RestoredDataState } from "@excalidraw/excalidraw/data/restore";
import type {
  ExcalidrawImageElement,
  FileId,
  NonDeletedExcalidrawElement,
  OrderedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
  BinaryFiles,
  ExcalidrawInitialDataState,
  UIAppState,
  ExcalidrawProps,
  PointerDownState,
} from "@excalidraw/excalidraw/types";
import type { ResolutionType } from "@excalidraw/common/utility-types";
import type { ResolvablePromise } from "@excalidraw/common/utils";

import CustomStats from "./CustomStats";
import {
  Provider,
  useAtom,
  useAtomValue,
  useAtomWithInitialValue,
  appJotaiStore,
} from "./app-jotai";
import {
  FIREBASE_STORAGE_PREFIXES,
  // isExcalidrawPlusSignedUser, // 仅用于命令面板 Links 内 Excalidraw+ 项，与该项一并注释
  STORAGE_KEYS,
  SYNC_BROWSER_TABS_TIMEOUT,
} from "./app_constants";
import Collab, {
  collabAPIAtom,
  isCollaboratingAtom,
  isOfflineAtom,
} from "./collab/Collab";
import { AppCanvasCreditsBadge } from "./components/AppCanvasCreditsBadge";
import { AppCanvasProjectTitle } from "./components/AppCanvasProjectTitle";
import { AppFooter } from "./components/AppFooter";
import { AppMainMenu } from "./components/AppMainMenu";
import { HomeApiKeyConfigDialog } from "./pages/home-entry/components/HomeApiKeyConfigDialog";
import { HomeCreditsDetailDialog } from "./pages/home-entry/components/HomeCreditsDetailDialog";
// import { AppWelcomeScreen } from "./components/AppWelcomeScreen"; // 与下方欢迎屏 JSX 一并启用
import {
  DesignAssistantCanvasImageLabels,
  DesignAssistantCanvasGeneratingStatusOverlay,
  DesignAssistantImageAdjustOverlays,
  DesignAssistantCanvasVideoLabels,
  DesignAssistantModal,
  DesignAssistantToggle,
  renderDesignAssistantVideoEmbeddable,
} from "./components/design-assistant";
import {
  CanvasMdToolbarButton,
  renderCanvasMdEmbeddable,
} from "./components/canvas-md";
import {
  CanvasMediaToolbarFlyout,
  CanvasAiGenerateToolbarButtons,
} from "./components/canvas-media";
import { CanvasImageGeneratorOverlay } from "./components/canvas-generator";
import {
  canvasMdEditElementIdAtom,
  isCanvasMdEmbeddableLink,
  syncCanvasMdLockedSceneDimensionsFromElement,
  validateDesignAssistantEmbeddable,
  getImageElementCanvasFilterForDesignAssistant,
  isImageCropBlockedForCanvasElement,
  prepareDesignAssistantFilesForExport,
  appStateWithoutFocusSelection,
  registerAppToastApi,
  applyLoadedProjectSceneToCanvas,
  clearAllDesignAssistantPlaceholderDotSpins,
  sanitizeCanvasSceneElements,
  clearHomePendingPrompt,
  consumeHomePendingPrompt,
  hasHomePendingComposerContent,
  homePendingToGenerationOptionsPatch,
  getActiveProjectId,
  getHbProjectIdFromLocation,
  resolveHbProjectIdForApi,
  flushHbProjectSceneSync,
  keepaliveHbProjectSceneSync,
  markHbProjectSceneSyncedFromServer,
  setHbProjectSceneSyncAllowed,
  loadProjectSceneFilesFromStore,
  normalizeProjectTitle,
  resolveProjectFromQuery,
  resolveStoredProjectName,
  setActiveProjectId,
  type LoadedProjectScene,
  prepareCanvasImageFromUploadSimple,
  notifyImageUploadSuccess,
  waitForNextPaint,
  insertCanvasImageGenerator,
  DesignAssistantAppShell,
  DesignAssistantPanelSlideProvider,
  assistantImageToolbarFlowHintAtom,
} from "./lib";
import { APP_V1_UNAUTHORIZED_EVENT } from "./lib/app/v1Unauthorized";

import {
  ExportToExcalidrawPlus,
  exportToExcalidrawPlus,
} from "./components/ExportToExcalidrawPlus";
import {
  exportToBackend,
  getCollaborationLinkData,
  importFromBackend,
  isCollaborationLink,
} from "./data";

import { updateStaleImageStatuses } from "./data/FileManager";
import { FileStatusStore } from "./data/fileStatusStore";
import {
  importFromLocalStorage,
  importUsernameFromLocalStorage,
} from "./data/localStorage";

import { loadFilesFromFirebase } from "./data/firebase";
import {
  LibraryIndexedDBAdapter,
  LibraryLocalStorageMigrationAdapter,
  LocalData,
  localStorageQuotaExceededAtom,
} from "./data/LocalData";
import {
  acknowledgeBrowserStorageVersion,
  isBrowserStorageStateNewer,
} from "./data/tabSync";
import { ShareDialog, shareDialogStateAtom } from "./share/ShareDialog";
import CollabError, { collabErrorIndicatorAtom } from "./collab/CollabError";
import { useHandleAppTheme } from "./useHandleAppTheme";
import { getPreferredLanguage } from "./app-language/language-detector";
import { useAppLangCode } from "./app-language/language-state";
import DebugCanvas, {
  debugRenderer,
  isVisualDebuggerEnabled,
  loadSavedDebugState,
} from "./components/DebugCanvas";
import { AIComponents } from "./components/AI";

import type { ChatPanelGenerationOptions } from "./api/v1";
import type { UserMessageSegment } from "./lib";

import "./index.scss";

import { AppSidebar } from "./components/AppSidebar";
import { CanvasSearchMediaProvider } from "./components/CanvasSearchMediaProvider";

import type { CollabAPI } from "./collab/Collab";

polyfill();

window.EXCALIDRAW_THROTTLE_RENDER = true;

declare global {
  interface BeforeInstallPromptEventChoiceResult {
    outcome: "accepted" | "dismissed";
  }

  interface BeforeInstallPromptEvent extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<BeforeInstallPromptEventChoiceResult>;
  }

  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

/* 与命令面板「安装 PWA」配套：恢复该项时取消注释
let pwaEvent: BeforeInstallPromptEvent | null = null;

// Adding a listener outside of the component as it may (?) need to be
// subscribed early to catch the event.
//
// Also note that it will fire only if certain heuristics are met (user has
// used the app for some time, etc.)
window.addEventListener(
  "beforeinstallprompt",
  (event: BeforeInstallPromptEvent) => {
    // prevent Chrome <= 67 from automatically showing the prompt
    event.preventDefault();
    // cache for later use
    pwaEvent = event;
  },
);
*/

let isSelfEmbedding = false;

if (window.self !== window.top) {
  try {
    const parentUrl = new URL(document.referrer);
    const currentUrl = new URL(window.location.href);
    if (parentUrl.origin === currentUrl.origin) {
      isSelfEmbedding = true;
    }
  } catch (error) {
    // ignore
  }
}

const shareableLinkConfirmDialog = {
  title: t("overwriteConfirm.modal.shareableLink.title"),
  description: (
    <Trans
      i18nKey="overwriteConfirm.modal.shareableLink.description"
      bold={(text) => <strong>{text}</strong>}
      br={() => <br />}
    />
  ),
  actionLabel: t("overwriteConfirm.modal.shareableLink.button"),
  color: "danger",
} as const;

type InitializeSceneResult = {
  scene: ExcalidrawInitialDataState | null;
  /** 与 HB 项目 scene 一并注入 Excalidraw，避免首帧缺图 → 灰底 × */
  initialFiles: BinaryFiles;
  /** HB 项目 hydrate 的权威快照，用于首屏结束后覆盖竞态污染 */
  hydratedScene?: LoadedProjectScene | null;
} & (
  | { isExternalScene: true; id: string; key: string }
  | { isExternalScene: false; id?: null; key?: null }
);

const initializeScene = async (opts: {
  collabAPI: CollabAPI | null;
  excalidrawAPI: ExcalidrawImperativeAPI;
}): Promise<InitializeSceneResult> => {
  const searchParams = new URLSearchParams(window.location.search);
  const id = searchParams.get("id");
  const projectParam = searchParams.get("project");
  const jsonBackendMatch = window.location.hash.match(
    /^#json=([a-zA-Z0-9_-]+),([a-zA-Z0-9_-]+)$/,
  );
  const externalUrlMatch = window.location.hash.match(/^#url=(.*)$/);

  const localDataState = importFromLocalStorage();

  let roomLinkData = getCollaborationLinkData(window.location.href);
  const isExternalScene = !!(id || jsonBackendMatch || roomLinkData);

  let scene: Omit<
    RestoredDataState,
    // we're not storing files in the scene database/localStorage, and instead
    // fetch them async from a different store
    "files"
  > & {
    scrollToContent?: boolean;
  };
  let initialFiles: BinaryFiles = {};
  let hydratedScene: LoadedProjectScene | null = null;

  if (!isExternalScene) {
    const projectFromUrl = getHbProjectIdFromLocation();
    if (projectFromUrl) {
      setActiveProjectId(projectFromUrl);
    }
    const { projectId, scene: projectScene } = await resolveProjectFromQuery(
      projectParam,
    );
    setActiveProjectId(projectId);
    const idbFiles = await loadProjectSceneFilesFromStore(
      projectScene.elements,
    );
    initialFiles = { ...idbFiles, ...(projectScene.files ?? {}) };
    const projectName = resolveStoredProjectName(
      undefined,
      projectScene.appState.name,
    );
    const projectAppState = {
      ...projectScene.appState,
      name: projectName,
    };
    const restoredElements = restoreElements(projectScene.elements, null, {
      repairBindings: true,
      deleteInvisibleElements: true,
    });
    const sanitizedElements = sanitizeCanvasSceneElements(
      restoredElements,
      initialFiles,
    );
    scene = {
      elements: sanitizedElements,
      appState: projectAppState,
    };
    hydratedScene = {
      elements: projectScene.elements,
      appState: projectAppState,
      files: initialFiles,
    };
    if (projectParam === "new") {
      const url = new URL(window.location.href);
      url.searchParams.delete("project");
      window.history.replaceState(
        {},
        APP_NAME,
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  } else {
    scene = {
      elements: restoreElements(localDataState?.elements, null, {
        repairBindings: true,
        deleteInvisibleElements: true,
      }),
      appState: appStateWithoutFocusSelection(
        restoreAppState(localDataState?.appState, null),
      ),
    };
  }
  if (isExternalScene) {
    if (
      // don't prompt if scene is empty
      !scene.elements.length ||
      // don't prompt for collab scenes because we don't override local storage
      roomLinkData ||
      // otherwise, prompt whether user wants to override current scene
      (await openConfirmModal(shareableLinkConfirmDialog))
    ) {
      if (jsonBackendMatch) {
        const imported = await importFromBackend(
          jsonBackendMatch[1],
          jsonBackendMatch[2],
        );

        scene = {
          elements: bumpElementVersions(
            restoreElements(imported.elements, null, {
              repairBindings: true,
              deleteInvisibleElements: true,
            }),
            localDataState?.elements,
          ),
          appState: appStateWithoutFocusSelection(
            restoreAppState(
              imported.appState,
              // local appState when importing from backend to ensure we restore
              // localStorage user settings which we do not persist on server.
              localDataState?.appState,
            ),
          ),
        };
      }
      scene.scrollToContent = true;
      if (!roomLinkData) {
        window.history.replaceState({}, APP_NAME, window.location.origin);
      }
    } else {
      // https://github.com/excalidraw/excalidraw/issues/1919
      if (document.hidden) {
        return new Promise((resolve, reject) => {
          window.addEventListener(
            "focus",
            () => initializeScene(opts).then(resolve).catch(reject),
            {
              once: true,
            },
          );
        });
      }

      roomLinkData = null;
      window.history.replaceState({}, APP_NAME, window.location.origin);
    }
  } else if (externalUrlMatch) {
    window.history.replaceState({}, APP_NAME, window.location.origin);

    const url = externalUrlMatch[1];
    try {
      const request = await fetch(window.decodeURIComponent(url));
      const data = await loadFromBlob(await request.blob(), null, null);
      if (
        !scene.elements.length ||
        (await openConfirmModal(shareableLinkConfirmDialog))
      ) {
        return {
          scene: data,
          initialFiles: {},
          hydratedScene: null,
          isExternalScene,
        };
      }
    } catch (error: any) {
      return {
        scene: {
          appState: {
            errorMessage: t("alerts.invalidSceneUrl"),
          },
        },
        initialFiles: {},
        hydratedScene: null,
        isExternalScene,
      };
    }
  }

  if (roomLinkData && opts.collabAPI) {
    const { excalidrawAPI } = opts;

    const scene = await opts.collabAPI.startCollaboration(roomLinkData);

    return {
      // when collaborating, the state may have already been updated at this
      // point (we may have received updates from other clients), so reconcile
      // elements and appState with existing state
      scene: {
        ...scene,
        appState: {
          ...restoreAppState(
            {
              ...scene?.appState,
              theme: localDataState?.appState?.theme || scene?.appState?.theme,
            },
            excalidrawAPI.getAppState(),
          ),
          // necessary if we're invoking from a hashchange handler which doesn't
          // go through App.initializeScene() that resets this flag
          isLoading: false,
        },
        elements: reconcileElements(
          scene?.elements || [],
          excalidrawAPI.getSceneElementsIncludingDeleted() as RemoteExcalidrawElement[],
          excalidrawAPI.getAppState(),
        ),
      },
      isExternalScene: true,
      id: roomLinkData.roomId,
      key: roomLinkData.roomKey,
      initialFiles: {},
      hydratedScene: null,
    };
  } else if (scene) {
    return isExternalScene && jsonBackendMatch
      ? {
          scene,
          isExternalScene,
          id: jsonBackendMatch[1],
          key: jsonBackendMatch[2],
          initialFiles: {},
          hydratedScene: null,
        }
      : { scene, isExternalScene: false, initialFiles, hydratedScene };
  }
  return {
    scene: null,
    isExternalScene: false,
    initialFiles: {},
    hydratedScene: null,
  };
};

const waitForExcalidrawInitialLoadReady = (
  excalidrawAPI: ExcalidrawImperativeAPI,
): Promise<void> =>
  new Promise((resolve) => {
    if (excalidrawAPI.isDestroyed) {
      resolve();
      return;
    }
    const tick = () => {
      if (excalidrawAPI.isDestroyed) {
        resolve();
        return;
      }
      const { isLoading, width, height } = excalidrawAPI.getAppState();
      if (!isLoading && width > 0 && height > 0) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  });

const finishInitialCanvasLoadSaveGate = (
  excalidrawAPI: ExcalidrawImperativeAPI,
) => {
  const projectId = resolveHbProjectIdForApi();
  LocalData.cancelPendingSave();
  if (projectId) {
    markHbProjectSceneSyncedFromServer(
      projectId,
      excalidrawAPI.getSceneElementsIncludingDeleted(),
      excalidrawAPI.getAppState(),
      excalidrawAPI.getFiles(),
    );
  }
  setHbProjectSceneSyncAllowed(true);
  LocalData.resumeSave("initialLoad");
};

export const ExcalidrawWrapper = () => {
  const excalidrawAPI = useExcalidrawAPI();

  const [errorMessage, setErrorMessage] = useState("");
  const isCollabDisabled = isRunningInIframe();

  const { editorTheme, appTheme, setAppTheme } = useHandleAppTheme();

  const [langCode, setLangCode] = useAppLangCode();

  // initial state
  // ---------------------------------------------------------------------------

  const initialStatePromiseRef = useRef<{
    promise: ResolvablePromise<ExcalidrawInitialDataState | null>;
  }>({ promise: null! });
  const initialStateSettledRef = useRef(false);
  const canvasInitGenerationRef = useRef(0);

  const resolveInitialState = useCallback(
    (value: ExcalidrawInitialDataState | null) => {
      if (initialStateSettledRef.current) {
        return;
      }
      initialStateSettledRef.current = true;
      initialStatePromiseRef.current.promise?.resolve(value);
    },
    [],
  );

  useEffect(() => {
    return () => {
      canvasBootstrapReadyRef.current = false;
      clearAllDesignAssistantPlaceholderDotSpins();
    };
  }, []);

  if (!initialStatePromiseRef.current.promise) {
    initialStatePromiseRef.current.promise =
      resolvablePromise<ExcalidrawInitialDataState | null>();
  }

  const debugCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    trackEvent("load", "frame", getFrame());
    // Delayed so that the app has a time to load the latest SW
    setTimeout(() => {
      trackEvent("load", "version", getVersion());
    }, VERSION_TIMEOUT);
  }, []);

  const [, setShareDialogState] = useAtom(shareDialogStateAtom);
  const [collabAPI] = useAtom(collabAPIAtom);
  const [isCollaborating] = useAtomWithInitialValue(isCollaboratingAtom, () => {
    return isCollaborationLink(window.location.href);
  });
  const collabError = useAtomValue(collabErrorIndicatorAtom);

  useHandleLibrary({
    excalidrawAPI,
    adapter: LibraryIndexedDBAdapter,
    // TODO maybe remove this in several months (shipped: 24-03-11)
    migrationAdapter: LibraryLocalStorageMigrationAdapter,
  });

  const [, forceRefresh] = useState(false);
  const [designAssistantOpen, setDesignAssistantOpen] = useState(true);
  const [initialGenerationOptions, setInitialGenerationOptions] = useState<
    Partial<ChatPanelGenerationOptions> | undefined
  >();
  const [initialComposerSegments, setInitialComposerSegments] = useState<
    readonly UserMessageSegment[] | undefined
  >();
  const [initialSelectedSkillBookId, setInitialSelectedSkillBookId] = useState<
    string | undefined
  >();
  const [initialSelectedSkillBookName, setInitialSelectedSkillBookName] =
    useState<string | undefined>();
  const [initialComposerAutoSend, setInitialComposerAutoSend] = useState(false);
  const [initialHistoryListLoading, setInitialHistoryListLoading] = useState(
    () => !!resolveHbProjectIdForApi(),
  );
  /** 首屏场景 hydrate / 清临时占位完成前为 false；首页 autoSend 须等其为 true */
  const [canvasBootstrapReady, setCanvasBootstrapReady] = useState(false);
  const canvasBootstrapReadyRef = useRef(false);

  useEffect(() => {
    const pending = consumeHomePendingPrompt();
    if (!pending) {
      setInitialComposerAutoSend(false);
      setInitialGenerationOptions(undefined);
      setInitialComposerSegments(undefined);
      setInitialSelectedSkillBookId(undefined);
      setInitialSelectedSkillBookName(undefined);
      return;
    }
    if (hasHomePendingComposerContent(pending)) {
      setDesignAssistantOpen(true);
    }
    if (pending.autoSend) {
      setInitialComposerAutoSend(true);
    }
    setInitialComposerSegments(pending.composerSegments);
    if (pending.selectedSkillBookId) {
      setInitialSelectedSkillBookId(pending.selectedSkillBookId);
    }
    if (pending.selectedSkillBookName) {
      setInitialSelectedSkillBookName(pending.selectedSkillBookName);
    }
    const patch = homePendingToGenerationOptionsPatch(pending);
    if (Object.keys(patch).length > 0) {
      setInitialGenerationOptions(patch);
    }
  }, []);

  useEffect(() => {
    registerAppToastApi(excalidrawAPI);
    return () => registerAppToastApi(null);
  }, [excalidrawAPI]);

  useEffect(() => {
    const onUnauthorized = () => setDesignAssistantOpen(false);
    window.addEventListener(APP_V1_UNAUTHORIZED_EVENT, onUnauthorized);
    return () => {
      window.removeEventListener(APP_V1_UNAUTHORIZED_EVENT, onUnauthorized);
    };
  }, []);

  useEffect(() => {
    if (isDevEnv()) {
      const debugState = loadSavedDebugState();

      if (debugState.enabled && !window.visualDebug) {
        window.visualDebug = {
          data: [],
        };
      } else {
        delete window.visualDebug;
      }
      forceRefresh((prev) => !prev);
    }
  }, [excalidrawAPI]);

  // ---------------------------------------------------------------------------
  // Hoisted loadImages
  // ---------------------------------------------------------------------------
  const loadImages = useCallback(
    (
      data: ResolutionType<typeof initializeScene>,
      isInitialLoad = false,
      whenStillCurrent?: () => boolean,
    ): Promise<void> => {
      const shouldApply = () => (whenStillCurrent ? whenStillCurrent() : true);
      if (!data.scene || !excalidrawAPI) {
        return Promise.resolve();
      }

      if (collabAPI?.isCollaborating()) {
        if (!data.scene.elements) {
          return Promise.resolve();
        }
        return collabAPI
          .fetchImageFilesFromFirebase({
            elements: data.scene.elements,
            forceFetchFiles: true,
          })
          .then(({ loadedFiles, erroredFiles }) => {
            if (!shouldApply()) {
              return;
            }
            excalidrawAPI.addFiles(loadedFiles);
            updateStaleImageStatuses({
              excalidrawAPI,
              erroredFiles,
              elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
            });
          });
      }

      const fileIds =
        data.scene.elements?.reduce((acc, element) => {
          if (isInitializedImageElement(element)) {
            return acc.concat(element.fileId);
          }
          return acc;
        }, [] as FileId[]) || [];

      if (data.isExternalScene) {
        if (fileIds.length) {
          // Direct Firebase call (not through FileManager), so track manually
          FileStatusStore.updateStatuses(fileIds.map((id) => [id, "loading"]));
        }
        return loadFilesFromFirebase(
          `${FIREBASE_STORAGE_PREFIXES.shareLinkFiles}/${data.id}`,
          data.key,
          fileIds,
        ).then(({ loadedFiles, erroredFiles }) => {
          if (!shouldApply()) {
            return;
          }
          excalidrawAPI.addFiles(loadedFiles);
          updateStaleImageStatuses({
            excalidrawAPI,
            erroredFiles,
            elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
          });
          FileStatusStore.updateStatuses([
            ...loadedFiles.map((f) => [f.id, "loaded"] as [FileId, "loaded"]),
            ...[...erroredFiles.keys()].map(
              (id) => [id, "error"] as [FileId, "error"],
            ),
          ]);
        });
      }

      if (isInitialLoad) {
        const loadFromIdb =
          fileIds.length > 0
            ? LocalData.fileStorage
                .getFiles(fileIds)
                .then(({ loadedFiles, erroredFiles }) => {
                  if (!shouldApply()) {
                    return;
                  }
                  if (loadedFiles.length) {
                    excalidrawAPI.addFiles(loadedFiles);
                  }
                  // 首屏勿标 error：与 hydrate 竞态会永久灰底 ×，由 bootstrap 末尾统一 reconcile
                })
            : Promise.resolve();
        // on fresh load, clear unused files from IDB (from previous session)
        void LocalData.fileStorage.clearObsoleteFiles({
          currentFileIds: fileIds,
        });
        return loadFromIdb;
      }

      return Promise.resolve();
    },
    [collabAPI, excalidrawAPI],
  );

  useEffect(() => {
    if (!excalidrawAPI || (!isCollabDisabled && !collabAPI)) {
      return;
    }

    let cancelled = false;
    const initGeneration = ++canvasInitGenerationRef.current;
    const isCurrentInit = () =>
      !cancelled && initGeneration === canvasInitGenerationRef.current;
    canvasBootstrapReadyRef.current = false;
    setCanvasBootstrapReady(false);
    setHbProjectSceneSyncAllowed(false);
    LocalData.pauseSave("initialLoad");
    LocalData.cancelPendingSave();
    clearAllDesignAssistantPlaceholderDotSpins();

    void (async () => {
      const api = excalidrawAPI;
      try {
        const data = await initializeScene({ collabAPI, excalidrawAPI: api });
        if (!isCurrentInit()) {
          return;
        }

        resolveInitialState(
          data.scene ? { ...data.scene, files: data.initialFiles } : null,
        );
        await waitForExcalidrawInitialLoadReady(api);
        if (!isCurrentInit()) {
          return;
        }

        await loadImages(data, /* isInitialLoad */ true, isCurrentInit);
        if (!isCurrentInit()) {
          return;
        }

        if (data.hydratedScene) {
          await applyLoadedProjectSceneToCanvas(api, data.hydratedScene);
        }

        if (!isCurrentInit()) {
          return;
        }

        const sceneFileIds =
          api.getSceneElementsIncludingDeleted()?.reduce((acc, element) => {
            if (isInitializedImageElement(element)) {
              return acc.concat(element.fileId);
            }
            return acc;
          }, [] as FileId[]) ?? [];
        if (sceneFileIds.length) {
          void LocalData.fileStorage.clearObsoleteFiles({
            currentFileIds: sceneFileIds,
          });
        }

        await waitForNextPaint();
        if (!isCurrentInit()) {
          return;
        }

        finishInitialCanvasLoadSaveGate(api);
      } catch (error) {
        console.error(error);
        if (isCurrentInit()) {
          resolveInitialState(null);
          LocalData.cancelPendingSave();
          LocalData.resumeSave("initialLoad");
        }
      } finally {
        if (isCurrentInit()) {
          canvasBootstrapReadyRef.current = true;
          setCanvasBootstrapReady(true);
        }
      }
    })();

    const onHashChange = async (event: HashChangeEvent) => {
      event.preventDefault();
      const libraryUrlTokens = parseLibraryTokensFromUrl();
      if (!libraryUrlTokens) {
        if (
          collabAPI?.isCollaborating() &&
          !isCollaborationLink(window.location.href)
        ) {
          collabAPI.stopCollaboration(false);
        }
        excalidrawAPI.updateScene({ appState: { isLoading: true } });

        initializeScene({ collabAPI, excalidrawAPI }).then((data) => {
          loadImages(data);
          if (data.scene) {
            excalidrawAPI.updateScene({
              elements: restoreElements(data.scene.elements, null, {
                repairBindings: true,
              }),
              appState: appStateWithoutFocusSelection(
                restoreAppState(data.scene.appState, null),
              ),
              captureUpdate: CaptureUpdateAction.IMMEDIATELY,
            });
          }
        });
      }
    };

    const syncData = debounce(() => {
      if (isTestEnv()) {
        return;
      }
      if (
        !document.hidden &&
        ((collabAPI && !collabAPI.isCollaborating()) || isCollabDisabled)
      ) {
        // don't sync if local state is newer or identical to browser state
        if (isBrowserStorageStateNewer(STORAGE_KEYS.VERSION_DATA_STATE)) {
          if (getActiveProjectId()) {
            // 多项目模式：场景在 IndexedDB；勿用（可能为空的）legacy localStorage 覆盖当前画布
            acknowledgeBrowserStorageVersion(STORAGE_KEYS.VERSION_DATA_STATE);
          } else {
            const localDataState = importFromLocalStorage();
            const username = importUsernameFromLocalStorage();
            setLangCode(getPreferredLanguage());
            excalidrawAPI.updateScene({
              ...localDataState,
              captureUpdate: CaptureUpdateAction.NEVER,
            });
            LibraryIndexedDBAdapter.load().then((data) => {
              if (data) {
                excalidrawAPI.updateLibrary({
                  libraryItems: data.libraryItems,
                });
              }
            });
            collabAPI?.setUsername(username || "");
          }
        }

        if (isBrowserStorageStateNewer(STORAGE_KEYS.VERSION_FILES)) {
          const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
          const currFiles = excalidrawAPI.getFiles();
          const fileIds =
            elements?.reduce((acc, element) => {
              if (
                isInitializedImageElement(element) &&
                // only load and update images that aren't already loaded
                !currFiles[element.fileId]
              ) {
                return acc.concat(element.fileId);
              }
              return acc;
            }, [] as FileId[]) || [];
          if (fileIds.length) {
            LocalData.fileStorage
              .getFiles(fileIds)
              .then(({ loadedFiles, erroredFiles }) => {
                if (loadedFiles.length) {
                  excalidrawAPI.addFiles(loadedFiles);
                }
                if (!canvasBootstrapReadyRef.current) {
                  return;
                }
                updateStaleImageStatuses({
                  excalidrawAPI,
                  erroredFiles,
                  elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
                });
              });
          }
        }
      }
    }, SYNC_BROWSER_TABS_TIMEOUT);

    const onUnload = () => {
      if (!canvasBootstrapReadyRef.current) {
        return;
      }
      LocalData.flushSave();
    };

    const visibilityChange = (event: FocusEvent | Event) => {
      if (event.type === EVENT.BLUR || document.hidden) {
        if (canvasBootstrapReadyRef.current) {
          LocalData.flushSave();
          void flushHbProjectSceneSync();
        }
      }
      if (
        event.type === EVENT.VISIBILITY_CHANGE ||
        event.type === EVENT.FOCUS
      ) {
        syncData();
      }
    };

    window.addEventListener(EVENT.HASHCHANGE, onHashChange, false);
    window.addEventListener(EVENT.UNLOAD, onUnload, false);
    window.addEventListener(EVENT.BLUR, visibilityChange, false);
    document.addEventListener(EVENT.VISIBILITY_CHANGE, visibilityChange, false);
    window.addEventListener(EVENT.FOCUS, visibilityChange, false);
    return () => {
      cancelled = true;
      setCanvasBootstrapReady(false);
      setHbProjectSceneSyncAllowed(false);
      LocalData.cancelPendingSave();
      LocalData.resumeSave("initialLoad");
      resolveInitialState(null);
      window.removeEventListener(EVENT.HASHCHANGE, onHashChange, false);
      window.removeEventListener(EVENT.UNLOAD, onUnload, false);
      window.removeEventListener(EVENT.BLUR, visibilityChange, false);
      window.removeEventListener(EVENT.FOCUS, visibilityChange, false);
      document.removeEventListener(
        EVENT.VISIBILITY_CHANGE,
        visibilityChange,
        false,
      );
    };
    // 勿把 loadImages 放进 deps：其引用随 collabAPI 变，会重复 initializeScene → 重复 project/detail
  }, [isCollabDisabled, collabAPI, excalidrawAPI, resolveInitialState]);

  useEffect(() => {
    const unloadHandler = (event: BeforeUnloadEvent) => {
      if (!canvasBootstrapReadyRef.current) {
        LocalData.cancelPendingSave();
        return;
      }

      LocalData.flushSave();
      void flushHbProjectSceneSync();

      const projectId = resolveHbProjectIdForApi();
      if (projectId && excalidrawAPI) {
        keepaliveHbProjectSceneSync(
          projectId,
          excalidrawAPI.getSceneElementsIncludingDeleted(),
          excalidrawAPI.getAppState(),
          excalidrawAPI.getFiles(),
        );
      }

      if (
        excalidrawAPI &&
        LocalData.fileStorage.shouldPreventUnload(
          excalidrawAPI.getSceneElements(),
        )
      ) {
        if (import.meta.env.VITE_APP_DISABLE_PREVENT_UNLOAD !== "true") {
          preventUnload(event);
        } else {
          console.warn(
            "preventing unload disabled (VITE_APP_DISABLE_PREVENT_UNLOAD)",
          );
        }
      }
    };
    window.addEventListener(EVENT.BEFORE_UNLOAD, unloadHandler);
    return () => {
      window.removeEventListener(EVENT.BEFORE_UNLOAD, unloadHandler);
    };
  }, [excalidrawAPI]);

  const onChange = (
    elements: readonly OrderedExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ) => {
    if (collabAPI?.isCollaborating()) {
      collabAPI.syncElements(elements);
    }

    // this check is redundant, but since this is a hot path, it's best
    // not to evaludate the nested expression every time
    if (!LocalData.isSavePaused()) {
      LocalData.save(elements, appState, files, () => {
        if (excalidrawAPI) {
          let didChange = false;

          const elements = excalidrawAPI
            .getSceneElementsIncludingDeleted()
            .map((element) => {
              if (
                LocalData.fileStorage.shouldUpdateImageElementStatus(element)
              ) {
                const newElement = newElementWith(element, { status: "saved" });
                if (newElement !== element) {
                  didChange = true;
                }
                return newElement;
              }
              return element;
            });

          if (didChange) {
            excalidrawAPI.updateScene({
              elements,
              captureUpdate: CaptureUpdateAction.NEVER,
            });
          }
        }
      });
    }

    // Render the debug scene if the debug canvas is available
    if (debugCanvasRef.current && excalidrawAPI) {
      debugRenderer(
        debugCanvasRef.current,
        appState,
        elements,
        window.devicePixelRatio,
      );
    }
  };

  const [latestShareableLink, setLatestShareableLink] = useState<string | null>(
    null,
  );

  const onExportToBackend = async (
    exportedElements: readonly NonDeletedExcalidrawElement[],
    appState: Partial<AppState>,
    files: BinaryFiles,
  ) => {
    if (exportedElements.length === 0) {
      throw new Error(t("alerts.cannotExportEmptyCanvas"));
    }
    try {
      const { url, errorMessage } = await exportToBackend(
        exportedElements,
        {
          ...appState,
          viewBackgroundColor: appState.exportBackground
            ? appState.viewBackgroundColor
            : getDefaultAppState().viewBackgroundColor,
        },
        files,
      );

      if (errorMessage) {
        throw new Error(errorMessage);
      }

      if (url) {
        setLatestShareableLink(url);
      }
    } catch (error: any) {
      if (error.name !== "AbortError") {
        const { width, height } = appState;
        console.error(error, {
          width,
          height,
          devicePixelRatio: window.devicePixelRatio,
        });
        throw new Error(error.message);
      }
    }
  };

  const renderCustomStats = (
    elements: readonly NonDeletedExcalidrawElement[],
    appState: UIAppState,
  ) => {
    return (
      <CustomStats
        setToast={(message) =>
          excalidrawAPI!.setToast({ message, variant: "success" })
        }
        appState={appState}
        elements={elements}
      />
    );
  };

  const isOffline = useAtomValue(isOfflineAtom);

  const localStorageQuotaExceeded = useAtomValue(localStorageQuotaExceededAtom);

  const onCollabDialogOpen = useCallback(
    () => setShareDialogState({ isOpen: true, type: "collaborationOnly" }),
    [setShareDialogState],
  );

  const validateEmbeddable = useCallback((link: string) => {
    if (isCanvasMdEmbeddableLink(link)) {
      return true;
    }
    return validateDesignAssistantEmbeddable(link);
  }, []);

  const renderEmbeddable = useCallback(
    (
      element: Parameters<NonNullable<ExcalidrawProps["renderEmbeddable"]>>[0],
      appState: Parameters<NonNullable<ExcalidrawProps["renderEmbeddable"]>>[1],
    ) => {
      const md = renderCanvasMdEmbeddable(element, appState, excalidrawAPI);
      if (md) {
        return md;
      }
      return renderDesignAssistantVideoEmbeddable(
        element,
        appState,
        excalidrawAPI,
      );
    },
    [excalidrawAPI],
  );

  const renderToolbarAddon = useCallback(
    () => (
      <>
        <CanvasMediaToolbarFlyout excalidrawAPI={excalidrawAPI} />
        <CanvasMdToolbarButton excalidrawAPI={excalidrawAPI} />
      </>
    ),
    [excalidrawAPI],
  );

  const handleToolbarGenerationMediaType = useCallback(
    async (type: ChatPanelGenerationOptions["type"]) => {
      if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
        return;
      }
      if (type === "image" || type === "video") {
        await insertCanvasImageGenerator(excalidrawAPI, type);
        return;
      }
      setDesignAssistantOpen(true);
      setInitialGenerationOptions({ type });
    },
    [excalidrawAPI],
  );

  const renderBeforeExtraTools = useCallback(
    () => (
      <CanvasAiGenerateToolbarButtons
        onSelectMediaType={handleToolbarGenerationMediaType}
      />
    ),
    [handleToolbarGenerationMediaType],
  );

  const assistantImageToolbarFlowHint = useAtomValue(
    assistantImageToolbarFlowHintAtom,
  );

  const getToolbarHint = useCallback(
    () => assistantImageToolbarFlowHint,
    [assistantImageToolbarFlowHint],
  );

  const onElementDoubleClick = useCallback(
    (
      element: Parameters<
        NonNullable<ExcalidrawProps["onElementDoubleClick"]>
      >[0],
    ) => {
      if (isQinghuiCanvasMdEmbeddableElement(element)) {
        appJotaiStore.set(canvasMdEditElementIdAtom, element.id);
        return true;
      }
      return false;
    },
    [],
  );

  const onPointerUp = useCallback(
    (
      _activeTool: AppState["activeTool"],
      pointerDownState: PointerDownState,
    ) => {
      if (
        !excalidrawAPI ||
        excalidrawAPI.isDestroyed ||
        !pointerDownState.resize.isResizing
      ) {
        return;
      }

      const selectedElementIds = excalidrawAPI.getAppState().selectedElementIds;
      let didSyncMdDimensions = false;
      for (const element of excalidrawAPI.getSceneElements()) {
        if (
          element.isDeleted ||
          !selectedElementIds[element.id] ||
          !isQinghuiCanvasMdEmbeddableElement(element)
        ) {
          continue;
        }
        if (
          syncCanvasMdLockedSceneDimensionsFromElement(
            excalidrawAPI,
            element.id,
          )
        ) {
          didSyncMdDimensions = true;
        }
      }
      if (didSyncMdDimensions && canvasBootstrapReadyRef.current) {
        LocalData.flushSave();
        void flushHbProjectSceneSync();
      }
    },
    [excalidrawAPI],
  );

  const isImageCropDisabled = useCallback(
    (element: ExcalidrawImageElement) =>
      isImageCropBlockedForCanvasElement(element),
    [],
  );

  const canvasMdEditingElementId = useAtomValue(canvasMdEditElementIdAtom);

  const getEditingEmbeddableElementId = useCallback(
    () => canvasMdEditingElementId,
    [canvasMdEditingElementId],
  );

  useEffect(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) {
      return;
    }
    const current = excalidrawAPI.getAppState().editingCanvasMdElementId;
    if (current === canvasMdEditingElementId) {
      return;
    }
    excalidrawAPI.updateScene({
      appState: { editingCanvasMdElementId: canvasMdEditingElementId },
      captureUpdate: CaptureUpdateAction.EVENTUALLY,
    });
  }, [canvasMdEditingElementId, excalidrawAPI]);

  // ---------------------------------------------------------------------------
  // onExport — intercepts file save to wait for pending image loads
  // ---------------------------------------------------------------------------
  const onExport: Required<ExcalidrawProps>["onExport"] = useCallback(
    async function* () {
      let snapshot = FileStatusStore.getSnapshot();
      const { pending, total } = FileStatusStore.getPendingCount(
        snapshot.value,
      );
      if (pending === 0) {
        return;
      }

      // Yield initial progress
      yield {
        type: "progress",
        progress: (total - pending) / total,
        message: `Loading images (${total - pending}/${total})...`,
      };

      // Wait for all pending images to finish
      while (true) {
        snapshot = await FileStatusStore.pull(snapshot.version);
        const { pending: nowPending, total: nowTotal } =
          FileStatusStore.getPendingCount(snapshot.value);

        yield {
          type: "progress",
          progress: (nowTotal - nowPending) / nowTotal,
          message: `Loading images (${nowTotal - nowPending}/${nowTotal})...`,
        };

        if (nowPending === 0) {
          await new Promise((r) => setTimeout(r, 500));
          yield {
            type: "progress",
            message: `Preparing export...`,
          };
          return;
        }
      }
    },
    [],
  );

  const prepareImageFileForInsert = useCallback(
    async (file: File) => {
      const prepared = await prepareCanvasImageFromUploadSimple(file);
      notifyImageUploadSuccess(excalidrawAPI);
      return prepared;
    },
    [excalidrawAPI],
  );

  // const onExport = () => {
  //   return new Promise((r) => setTimeout(r, 2500));
  //   // console.log("onExport");
  // };

  // browsers generally prevent infinite self-embedding, there are
  // cases where it still happens, and while we disallow self-embedding
  // by not whitelisting our own origin, this serves as an additional guard
  if (isSelfEmbedding) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          height: "100%",
        }}
      >
        <h1>I'm not a pretzel!</h1>
      </div>
    );
  }

  /* 命令面板「Links」分组：暂时整段注释，恢复时取消注释即可
  const ExcalidrawPlusCommand = {
    label: "Excalidraw+",
    category: DEFAULT_CATEGORIES.links,
    predicate: true,
    icon: <div style={{ width: 14 }}>{ExcalLogo}</div>,
    keywords: ["plus", "cloud", "server"],
    perform: () => {
      window.open(
        `${
          import.meta.env.VITE_APP_PLUS_LP
        }/plus?utm_source=excalidraw&utm_medium=app&utm_content=command_palette`,
        "_blank",
      );
    },
  };
  const ExcalidrawPlusAppCommand = {
    label: "Sign up",
    category: DEFAULT_CATEGORIES.links,
    predicate: true,
    icon: <div style={{ width: 14 }}>{ExcalLogo}</div>,
    keywords: [
      "excalidraw",
      "plus",
      "cloud",
      "server",
      "signin",
      "login",
      "signup",
    ],
    perform: () => {
      window.open(
        `${
          import.meta.env.VITE_APP_PLUS_APP
        }?utm_source=excalidraw&utm_medium=app&utm_content=command_palette`,
        "_blank",
      );
    },
  };
  */

  return (
    <DesignAssistantPanelSlideProvider open={designAssistantOpen}>
      <DesignAssistantAppShell isCollaborating={isCollaborating}>
        <div style={{ height: "100%" }}>
          <Excalidraw
            onChange={onChange}
            onExport={onExport}
            validateEmbeddable={validateEmbeddable}
            renderEmbeddable={renderEmbeddable}
            renderToolbarAddon={renderToolbarAddon}
            renderBeforeExtraTools={renderBeforeExtraTools}
            getToolbarHint={getToolbarHint}
            onElementDoubleClick={onElementDoubleClick}
            onPointerUp={onPointerUp}
            getEditingEmbeddableElementId={getEditingEmbeddableElementId}
            getImageElementCanvasFilter={
              getImageElementCanvasFilterForDesignAssistant
            }
            isImageCropDisabled={isImageCropDisabled}
            prepareBinaryFilesForExport={prepareDesignAssistantFilesForExport}
            prepareImageFileForInsert={prepareImageFileForInsert}
            initialData={initialStatePromiseRef.current.promise}
            isCollaborating={isCollaborating}
            onPointerUpdate={collabAPI?.onPointerUpdate}
            UIOptions={{
              /** 首页已移除 Excalidraw 欢迎屏；空画布时不要自动打开欢迎层 */
              welcomeScreen: false,
              /** 窄屏（≤599px）仍用顶部工具栏（tablet compact UI），不走底部 MobileToolBar */
              getFormFactor: (width, height) => {
                const defaultFactor = getFormFactor(width, height);
                if (width <= MQ_MAX_MOBILE && defaultFactor === "phone") {
                  return "tablet";
                }
                return defaultFactor;
              },
              canvasActions: {
                toggleTheme: true,
                export: {
                  onExportToBackend,
                  renderCustomUI: excalidrawAPI
                    ? (elements, appState, files) => {
                        return (
                          <ExportToExcalidrawPlus
                            elements={elements}
                            appState={appState}
                            files={files}
                            name={excalidrawAPI.getName()}
                            onError={(error: Error) => {
                              excalidrawAPI?.updateScene({
                                appState: {
                                  errorMessage: error.message,
                                },
                              });
                            }}
                            onSuccess={() => {
                              excalidrawAPI.updateScene({
                                appState: { openDialog: null },
                              });
                            }}
                          />
                        );
                      }
                    : undefined,
                },
              },
            }}
            langCode={langCode}
            renderCustomStats={renderCustomStats}
            detectScroll={false}
            handleKeyboardGlobally={true}
            autoFocus={true}
            theme={editorTheme}
            onThemeChange={setAppTheme}
            renderTopLeftUI={() => (
              <AppCanvasProjectTitle sceneReady={canvasBootstrapReady} />
            )}
            renderTopRightUI={(isMobile) => {
              const showCollabExtras =
                !isMobile && collabAPI && !isCollabDisabled;

              return (
                <div className="excalidraw-ui-top-right">
                  {showCollabExtras && collabError.message && (
                    <CollabError collabError={collabError} />
                  )}
                  <div className="design-assistant-top-right-cluster">
                    <AppCanvasCreditsBadge />
                    <DesignAssistantToggle
                      open={designAssistantOpen}
                      onToggle={() => setDesignAssistantOpen((open) => !open)}
                    />
                  </div>
                </div>
              );
            }}
            onLinkOpen={(element, event) => {
              if (element.link && isElementLink(element.link)) {
                event.preventDefault();
                excalidrawAPI?.setViewport({
                  target: element.link,
                  fit: "scale-down",
                  animation: true,
                });
              }
            }}
          >
            <AppMainMenu
              onCollabDialogOpen={onCollabDialogOpen}
              isCollaborating={isCollaborating}
              isCollabEnabled={!isCollabDisabled}
              theme={appTheme}
              refresh={() => forceRefresh((prev) => !prev)}
            />
            {/* <AppWelcomeScreen
          onCollabDialogOpen={onCollabDialogOpen}
          isCollabEnabled={!isCollabDisabled}
        /> */}
            <OverwriteConfirmDialog>
              <OverwriteConfirmDialog.Actions.ExportToImage />
              <OverwriteConfirmDialog.Actions.SaveToDisk />
              {excalidrawAPI && (
                <OverwriteConfirmDialog.Action
                  title={t("overwriteConfirm.action.excalidrawPlus.title")}
                  actionLabel={t(
                    "overwriteConfirm.action.excalidrawPlus.button",
                  )}
                  onClick={() => {
                    exportToExcalidrawPlus(
                      excalidrawAPI.getSceneElements(),
                      excalidrawAPI.getAppState(),
                      excalidrawAPI.getFiles(),
                      excalidrawAPI.getName(),
                    );
                  }}
                >
                  {t("overwriteConfirm.action.excalidrawPlus.description")}
                </OverwriteConfirmDialog.Action>
              )}
            </OverwriteConfirmDialog>
            <AppFooter onChange={() => excalidrawAPI?.refresh()} />
            {excalidrawAPI && <AIComponents excalidrawAPI={excalidrawAPI} />}
            {excalidrawAPI && (
              <DesignAssistantCanvasImageLabels excalidrawAPI={excalidrawAPI} />
            )}
            {excalidrawAPI && (
              <DesignAssistantCanvasGeneratingStatusOverlay
                excalidrawAPI={excalidrawAPI}
              />
            )}
            {excalidrawAPI && (
              <CanvasImageGeneratorOverlay excalidrawAPI={excalidrawAPI} />
            )}
            {excalidrawAPI && (
              <DesignAssistantImageAdjustOverlays
                excalidrawAPI={excalidrawAPI}
              />
            )}
            {excalidrawAPI && (
              <DesignAssistantCanvasVideoLabels excalidrawAPI={excalidrawAPI} />
            )}

            {/* 与工具栏 Generate 一致：暂时隐藏「文字至图表」隧道入口 */}
            {/* <TTDDialogTrigger /> */}
            {isCollaborating && isOffline && (
              <div className="alertalert--warning">
                {t("alerts.collabOfflineWarning")}
              </div>
            )}
            {localStorageQuotaExceeded && (
              <div className="alert alert--danger">
                {t("alerts.localStorageQuotaExceeded")}
              </div>
            )}
            {latestShareableLink && (
              <ShareableLinkDialog
                link={latestShareableLink}
                onCloseRequest={() => setLatestShareableLink(null)}
                setErrorMessage={setErrorMessage}
              />
            )}
            {excalidrawAPI && !isCollabDisabled && (
              <Collab excalidrawAPI={excalidrawAPI} />
            )}

            <DesignAssistantModal
              open={designAssistantOpen}
              onClose={() => setDesignAssistantOpen(false)}
              excalidrawAPI={excalidrawAPI}
              initialGenerationOptions={initialGenerationOptions}
              onInitialGenerationOptionsApplied={() =>
                setInitialGenerationOptions(undefined)
              }
              initialComposerSegments={initialComposerSegments}
              onInitialComposerSegmentsApplied={() =>
                setInitialComposerSegments(undefined)
              }
              initialSelectedSkillBookId={initialSelectedSkillBookId}
              onInitialSelectedSkillBookIdApplied={() =>
                setInitialSelectedSkillBookId(undefined)
              }
              initialSelectedSkillBookName={initialSelectedSkillBookName}
              onInitialSelectedSkillBookNameApplied={() =>
                setInitialSelectedSkillBookName(undefined)
              }
              initialComposerAutoSend={initialComposerAutoSend}
              onInitialComposerAutoSendApplied={() => {
                clearHomePendingPrompt();
                setInitialComposerAutoSend(false);
                setInitialGenerationOptions(undefined);
                setInitialComposerSegments(undefined);
                setInitialSelectedSkillBookId(undefined);
                setInitialSelectedSkillBookName(undefined);
              }}
              initialHistoryListGatePending={
                initialHistoryListLoading || !canvasBootstrapReady
              }
              onInitialHistoryListLoadingChange={setInitialHistoryListLoading}
            />

            <ShareDialog
              collabAPI={collabAPI}
              onExportToBackend={async () => {
                if (excalidrawAPI) {
                  try {
                    await onExportToBackend(
                      excalidrawAPI.getSceneElements(),
                      excalidrawAPI.getAppState(),
                      excalidrawAPI.getFiles(),
                    );
                  } catch (error: any) {
                    setErrorMessage(error.message);
                  }
                }
              }}
            />

            <AppSidebar />
            <CanvasSearchMediaProvider />

            <HomeApiKeyConfigDialog />
            <HomeCreditsDetailDialog />

            {errorMessage && (
              <ErrorDialog onClose={() => setErrorMessage("")}>
                {errorMessage}
              </ErrorDialog>
            )}

            <CommandPalette
              customCommandPaletteItems={
                [
                  /* 隐藏命令面板「App」分组：取消注释即可恢复
            {
              label: t("labels.liveCollaboration"),
              category: DEFAULT_CATEGORIES.app,
              keywords: [
                "team",
                "multiplayer",
                "share",
                "public",
                "session",
                "invite",
              ],
              icon: usersIcon,
              perform: () => {
                setShareDialogState({
                  isOpen: true,
                  type: "collaborationOnly",
                });
              },
            },
            {
              label: t("roomDialog.button_stopSession"),
              category: DEFAULT_CATEGORIES.app,
              predicate: () => !!collabAPI?.isCollaborating(),
              keywords: [
                "stop",
                "session",
                "end",
                "leave",
                "close",
                "exit",
                "collaboration",
              ],
              perform: () => {
                if (collabAPI) {
                  collabAPI.stopCollaboration();
                  if (!collabAPI.isCollaborating()) {
                    setShareDialogState({ isOpen: false });
                  }
                }
              },
            },
            {
              label: t("labels.share"),
              category: DEFAULT_CATEGORIES.app,
              predicate: true,
              icon: share,
              keywords: [
                "link",
                "shareable",
                "readonly",
                "export",
                "publish",
                "snapshot",
                "url",
                "collaborate",
                "invite",
              ],
              perform: async () => {
                setShareDialogState({ isOpen: true, type: "share" });
              },
            },
            */
                  /* 命令面板底部「Links」分组（GitHub / 关注我们 / Discord / YouTube / Excalidraw+ / Sign up）：暂不展示，取消本段注释即可恢复
            {
              label: "GitHub",
              icon: GithubIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: [
                "issues",
                "bugs",
                "requests",
                "report",
                "features",
                "social",
                "community",
              ],
              perform: () => {
                window.open(
                  "https://github.com/excalidraw/excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: t("labels.followUs"),
              icon: XBrandIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: ["twitter", "contact", "social", "community"],
              perform: () => {
                window.open(
                  "https://x.com/excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: t("labels.discordChat"),
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              icon: DiscordIcon,
              keywords: [
                "chat",
                "talk",
                "contact",
                "bugs",
                "requests",
                "report",
                "feedback",
                "suggestions",
                "social",
                "community",
              ],
              perform: () => {
                window.open(
                  "https://discord.gg/UexuTaE",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: "YouTube",
              icon: youtubeIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: ["features", "tutorials", "howto", "help", "community"],
              perform: () => {
                window.open(
                  "https://youtube.com/@excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            ...(isExcalidrawPlusSignedUser
              ? [
                  {
                    ...ExcalidrawPlusAppCommand,
                    label: "Sign in / Go to Excalidraw+",
                  },
                ]
              : [ExcalidrawPlusCommand, ExcalidrawPlusAppCommand]),
            */
                  /* 隐藏命令面板「导出到 Excalidraw+」；取消注释即可恢复
            {
              label: t("overwriteConfirm.action.excalidrawPlus.button"),
              category: DEFAULT_CATEGORIES.export,
              icon: exportToPlus,
              predicate: true,
              keywords: ["plus", "export", "save", "backup"],
              perform: () => {
                if (excalidrawAPI) {
                  exportToExcalidrawPlus(
                    excalidrawAPI.getSceneElements(),
                    excalidrawAPI.getAppState(),
                    excalidrawAPI.getFiles(),
                    excalidrawAPI.getName(),
                  );
                }
              },
            },
            */
                  /* 隐藏命令面板「App」：安装 PWA；取消注释即可恢复
            {
              label: t("labels.installPWA"),
              category: DEFAULT_CATEGORIES.app,
              predicate: () => !!pwaEvent,
              perform: () => {
                if (pwaEvent) {
                  pwaEvent.prompt();
                  pwaEvent.userChoice.then(() => {
                    // event cannot be reused, but we'll hopefully
                    // grab new one as the event should be fired again
                    pwaEvent = null;
                  });
                }
              },
            },
            */
                ]
              }
            />
            {isVisualDebuggerEnabled() && excalidrawAPI && (
              <DebugCanvas
                appState={excalidrawAPI.getAppState()}
                scale={window.devicePixelRatio}
                ref={debugCanvasRef}
              />
            )}
          </Excalidraw>
        </div>
        {initialHistoryListLoading && (
          <div
            className="home-entry-canvas-loading home-entry-canvas-loading--overlay"
            role="status"
            aria-live="polite"
            aria-busy="true"
          >
            加载画布…
          </div>
        )}
      </DesignAssistantAppShell>
    </DesignAssistantPanelSlideProvider>
  );
};

/** 测试与旧引用仍从 App 默认导出挂载画布 */
const ExcalidrawApp = () => (
  <Provider store={appJotaiStore}>
    <ExcalidrawAPIProvider>
      <ExcalidrawWrapper />
    </ExcalidrawAPIProvider>
  </Provider>
);

export default ExcalidrawApp;
