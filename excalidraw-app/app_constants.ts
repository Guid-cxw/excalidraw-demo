// time constants (ms)
/** 首页新建项目的初始缩放（0.2 = 20%） */
export const CANVAS_INITIAL_ZOOM = 0.2;

export const SAVE_TO_LOCAL_STORAGE_TIMEOUT = 300;
/** 画布同步服务端（较本地 IDB 更疏，避免占位动画等触发连发） */
export const HB_PROJECT_SCENE_SYNC_TIMEOUT = 2000;
export const INITIAL_SCENE_UPDATE_TIMEOUT = 5000;
export const FILE_UPLOAD_TIMEOUT = 300;
export const LOAD_IMAGES_TIMEOUT = 500;
export const SYNC_FULL_SCENE_INTERVAL_MS = 20000;
export const SYNC_BROWSER_TABS_TIMEOUT = 50;
export const CURSOR_SYNC_TIMEOUT = 33; // ~30fps
export const DELETED_ELEMENT_TIMEOUT = 24 * 60 * 60 * 1000; // 1 day

// should be aligned with MAX_ALLOWED_FILE_BYTES
export const FILE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024; // 4 MiB
// 1 year (https://stackoverflow.com/a/25201898/927631)
export const FILE_CACHE_MAX_AGE_SEC = 31536000;

export const WS_EVENTS = {
  SERVER_VOLATILE: "server-volatile-broadcast",
  SERVER: "server-broadcast",
  USER_FOLLOW_CHANGE: "user-follow",
  USER_FOLLOW_ROOM_CHANGE: "user-follow-room-change",
} as const;

export enum WS_SUBTYPES {
  INVALID_RESPONSE = "INVALID_RESPONSE",
  INIT = "SCENE_INIT",
  UPDATE = "SCENE_UPDATE",
  MOUSE_LOCATION = "MOUSE_LOCATION",
  IDLE_STATUS = "IDLE_STATUS",
  USER_VISIBLE_SCENE_BOUNDS = "USER_VISIBLE_SCENE_BOUNDS",
}

export const FIREBASE_STORAGE_PREFIXES = {
  shareLinkFiles: `/files/shareLinks`,
  collabFiles: `/files/rooms`,
};

export const ROOM_ID_BYTES = 10;

export const STORAGE_KEYS = {
  LOCAL_STORAGE_ELEMENTS: "excalidraw",
  LOCAL_STORAGE_APP_STATE: "excalidraw-state",
  LOCAL_STORAGE_COLLAB: "excalidraw-collab",
  LOCAL_STORAGE_THEME: "excalidraw-theme",
  LOCAL_STORAGE_DEBUG: "excalidraw-debug",
  VERSION_DATA_STATE: "version-dataState",
  VERSION_FILES: "version-files",

  IDB_LIBRARY: "excalidraw-library",
  IDB_TTD_CHATS: "excalidraw-ttd-chats",

  /** 已绑定 API Key 的脱敏展示值（鉴权由 Bearer token 承担） */
  LOCAL_STORAGE_APP_V1_API_KEY: "excalidraw-app-v1-api-key",

  /** 手机号登录后缓存的 access token（请求头 Authorization） */
  LOCAL_STORAGE_APP_V1_AUTH_TOKEN: "excalidraw-app-v1-auth-token",

  /** 手机号登录后缓存的 refresh token（用于刷新 access token） */
  LOCAL_STORAGE_APP_V1_REFRESH_TOKEN: "excalidraw-app-v1-refresh-token",

  /** 手机号登录后缓存的 token 类型（如 Bearer） */
  LOCAL_STORAGE_APP_V1_AUTH_TOKEN_TYPE: "excalidraw-app-v1-auth-token-type",

  /** 短信登录后缓存的手机号（个人中心展示） */
  LOCAL_STORAGE_APP_V1_USER_PHONE: "excalidraw-app-v1-user-phone",

  /** 当前活跃本地项目 id */
  LOCAL_STORAGE_ACTIVE_PROJECT_ID: "excalidraw-active-project-id",

  // do not use apart from migrations
  __LEGACY_LOCAL_STORAGE_LIBRARY: "excalidraw-library",
} as const;

export const COOKIES = {
  AUTH_STATE_COOKIE: "excplus-auth",
} as const;

export const isExcalidrawPlusSignedUser = document.cookie.includes(
  COOKIES.AUTH_STATE_COOKIE,
);
