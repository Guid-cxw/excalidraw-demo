/// <reference types="vite-plugin-pwa/vanillajs" />
/// <reference types="vite-plugin-pwa/info" />
/// <reference types="vite-plugin-svgr/client" />
interface ImportMetaEnv {
  // 开发服务器端口
  VITE_APP_PORT: string;

  // 开发服务器代理目标（配置见 vite.config.mts 的 server.proxy）
  VITE_APP_API_PROXY: string;

  // 业务 API v1 根路径（见 .env.* 与 excalidraw-app/api/v1.ts）
  VITE_APP_API_V1_BASE: string;

  /** 站点根 URL（index.html 分享预览 og:image / canonical） */
  VITE_APP_PUBLIC_ORIGIN: string;

  /** 设计助手成视频允许的外链 origin（逗号分隔，可选） */
  VITE_APP_DESIGN_ASSISTANT_VIDEO_ORIGINS?: string;

  /** 绑定 API Key 接口 RSA 公钥（PEM，可选；默认使用内置公钥） */
  VITE_APP_HB_BIND_API_KEY_RSA_PUBLIC_KEY?: string;

  VITE_APP_BACKEND_V2_GET_URL: string;
  VITE_APP_BACKEND_V2_POST_URL: string;

  // 协同编辑 WebSocket 服务器地址
  VITE_APP_WS_SERVER_URL: string;

  // 仅在使用与 excalidraw.com 相同的协同流程时配置
  VITE_APP_PORTAL_URL: string;
  VITE_APP_AI_BACKEND: string;

  VITE_APP_FIREBASE_CONFIG: string;

  // 是否禁用实时重载 / HMR；调试 Service Worker 时通常需要关闭
  VITE_APP_DEV_DISABLE_LIVE_RELOAD: string;

  VITE_APP_DISABLE_SENTRY: string;

  // 设为 false 时默认展开 checker 覆盖层
  VITE_APP_COLLAPSE_OVERLAY: string;

  // 是否在开发服务器中启用 ESLint
  VITE_APP_ENABLE_ESLINT: string;

  // 是否在开发服务器中启用 PWA
  VITE_APP_ENABLE_PWA: string;

  VITE_APP_PLUS_LP: string;

  VITE_APP_PLUS_APP: string;

  VITE_APP_GIT_SHA: string;

  MODE: string;

  DEV: string;
  PROD: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
