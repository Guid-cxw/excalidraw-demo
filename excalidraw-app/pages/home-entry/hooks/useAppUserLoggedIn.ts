import { useEffect, useState } from "react";

import {
  APP_USER_SESSION_CHANGED_EVENT,
  isAppUserLoggedIn,
} from "../../../lib";

/** 订阅登录态变更，供首页顶栏、推广卡片等复用 */
export const useAppUserLoggedIn = (): boolean => {
  const [loggedIn, setLoggedIn] = useState(() => isAppUserLoggedIn());

  useEffect(() => {
    const sync = () => {
      setLoggedIn(isAppUserLoggedIn());
    };
    window.addEventListener(APP_USER_SESSION_CHANGED_EVENT, sync);
    return () => {
      window.removeEventListener(APP_USER_SESSION_CHANGED_EVENT, sync);
    };
  }, []);

  return loggedIn;
};
