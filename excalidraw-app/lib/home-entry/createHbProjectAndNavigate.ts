import { insertHbProject, copyHbProjectFromTemplate } from "../../api/v1";
import { clearAllDesignAssistantPlaceholderDotSpins } from "../app/designAssistantCanvasImage";
import { resetHbProjectSceneSyncState } from "../app/hbProjectSceneSync";
import {
  buildNewHbProjectAppState,
  clearHomePendingPrompt,
  ensureLocalProjectRecord,
  setHomePendingPrompt,
  type HomePendingPrompt,
} from "../app/projects";
import { showAppToast } from "../app/appToast";

import { DEFAULT_PROJECT_DISPLAY_TITLE } from "./homeEntryFormat";
import {
  ensureHomeApiKeyConfiguredOrPrompt,
  ensureHomeUserLoggedInOrPrompt,
} from "./homeDialogs";
import { navigateToCanvas } from "./homeEntryNav";

let hbProjectCreateInFlight = false;

const createHbProjectRecord = async (): Promise<string> => {
  resetHbProjectSceneSyncState();
  clearAllDesignAssistantPlaceholderDotSpins();

  const appState = buildNewHbProjectAppState(DEFAULT_PROJECT_DISPLAY_TITLE);
  const projectId = await insertHbProject({
    title: DEFAULT_PROJECT_DISPLAY_TITLE,
    appState,
  });
  await ensureLocalProjectRecord({
    id: projectId,
    title: DEFAULT_PROJECT_DISPLAY_TITLE,
    appState,
  });
  return projectId;
};

export const createHbProjectAndNavigate = async (
  navigate: (path: string) => void,
): Promise<string> => {
  clearHomePendingPrompt();
  const projectId = await createHbProjectRecord();
  navigateToCanvas(navigate, { project: projectId });
  return projectId;
};

/** 首页输入后：新建服务端项目、携带待发送内容跳转画布 */
export const submitHomeEntryToCanvas = async (
  navigate: (path: string) => void,
  pendingPrompt: HomePendingPrompt,
): Promise<string> => {
  setHomePendingPrompt({ ...pendingPrompt, autoSend: true });
  const projectId = await createHbProjectRecord();
  navigateToCanvas(navigate, { project: projectId });
  return projectId;
};

const withHbProjectNavigateToast = async <T>(
  action: () => Promise<T>,
  errorFallback = "新建项目失败，请稍后重试",
): Promise<T | null> => {
  if (hbProjectCreateInFlight) {
    return null;
  }
  if (!ensureHomeUserLoggedInOrPrompt()) {
    return null;
  }
  if (!ensureHomeApiKeyConfiguredOrPrompt()) {
    return null;
  }
  hbProjectCreateInFlight = true;
  try {
    return await action();
  } catch (error) {
    const message = error instanceof Error ? error.message : errorFallback;
    showAppToast(message, "error");
    return null;
  } finally {
    hbProjectCreateInFlight = false;
  }
};

export const createHbProjectAndNavigateWithToast = (
  navigate: (path: string) => void,
): Promise<string | null> =>
  withHbProjectNavigateToast(() => createHbProjectAndNavigate(navigate));

export const submitHomeEntryToCanvasWithToast = (
  navigate: (path: string) => void,
  pendingPrompt: HomePendingPrompt,
): Promise<string | null> =>
  withHbProjectNavigateToast(() =>
    submitHomeEntryToCanvas(navigate, pendingPrompt),
  );

/** 从灵感模版复制项目并跳转画布 */
export const copyHbProjectFromTemplateAndNavigate = async (
  navigate: (path: string) => void,
  opts: { hbConfigId: string; title: string },
): Promise<string> => {
  resetHbProjectSceneSyncState();
  clearAllDesignAssistantPlaceholderDotSpins();
  clearHomePendingPrompt();

  const { projectId } = await copyHbProjectFromTemplate({
    hbConfigId: opts.hbConfigId,
    title: opts.title,
  });
  await ensureLocalProjectRecord({ id: projectId, title: opts.title });
  navigateToCanvas(navigate, { project: projectId });
  return projectId;
};

export const copyHbProjectFromTemplateAndNavigateWithToast = (
  navigate: (path: string) => void,
  opts: { hbConfigId: string; title: string },
): Promise<string | null> =>
  withHbProjectNavigateToast(
    () => copyHbProjectFromTemplateAndNavigate(navigate, opts),
    "复制项目失败，请稍后重试",
  );
