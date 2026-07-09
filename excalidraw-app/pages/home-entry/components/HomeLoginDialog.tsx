import clsx from "clsx";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  formatV1RequestError,
  loginWithSmsCode,
  sendUserSmsCode,
} from "../../../api/v1";
import { showAppToast } from "../../../lib/app/appToast";
import {
  writeAppV1ApiKeyToLocalStorage,
  writeAppV1AuthTokenToLocalStorage,
} from "../../../lib/app/appClientUtils";
import {
  HOME_LOGIN_DIALOG_OPEN_EVENT,
  consumeHomeLoginDialogAfterAuthLoss,
  isValidCnMobilePhone,
  normalizeCnMobilePhoneInput,
} from "../../../lib/home-entry/homeDialogs";
import loginTopImage from "../../../static/image/login-top.jpg";

const SMS_COOLDOWN_SECONDS = 60;
const LOGIN_SUCCESS_RELOAD_DELAY_SEC = 2;

const buildLoginSuccessReloadToastMessage = (secondsLeft: number): string =>
  `登录成功，${secondsLeft} 秒后刷新页面`;

export const HomeLoginDialog: React.FC = () => {
  const phoneRef = useRef<HTMLInputElement>(null);
  const reloadIntervalRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [formError, setFormError] = useState("");
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [smsCooldown, setSmsCooldown] = useState(0);

  const closeDialog = useCallback(() => {
    setOpen(false);
  }, []);

  const clearLoginReloadCountdown = useCallback(() => {
    if (reloadIntervalRef.current !== null) {
      window.clearInterval(reloadIntervalRef.current);
      reloadIntervalRef.current = null;
    }
  }, []);

  const scheduleReloadAfterLoginSuccess = useCallback(() => {
    clearLoginReloadCountdown();
    closeDialog();
    let secondsLeft = LOGIN_SUCCESS_RELOAD_DELAY_SEC;
    showAppToast(buildLoginSuccessReloadToastMessage(secondsLeft), "success");

    reloadIntervalRef.current = window.setInterval(() => {
      secondsLeft -= 1;
      if (secondsLeft > 0) {
        showAppToast(
          buildLoginSuccessReloadToastMessage(secondsLeft),
          "success",
        );
        return;
      }
      clearLoginReloadCountdown();
      window.location.reload();
    }, 1000);
  }, [clearLoginReloadCountdown, closeDialog]);

  const openDialog = useCallback(() => {
    setPhone("");
    setCode("");
    setFormError("");
    setSmsCooldown(0);
    setOpen(true);
  }, []);

  useEffect(() => {
    const onRequestOpen = () => openDialog();
    window.addEventListener(HOME_LOGIN_DIALOG_OPEN_EVENT, onRequestOpen);
    return () => {
      window.removeEventListener(HOME_LOGIN_DIALOG_OPEN_EVENT, onRequestOpen);
    };
  }, [openDialog]);

  useEffect(() => {
    if (consumeHomeLoginDialogAfterAuthLoss()) {
      openDialog();
    }
  }, [openDialog]);

  useEffect(() => {
    return () => {
      clearLoginReloadCountdown();
    };
  }, [clearLoginReloadCountdown]);

  useEffect(() => {
    if (!open) {
      return;
    }
    phoneRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        closeDialog();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeDialog, isSubmitting, open]);

  useEffect(() => {
    if (smsCooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setSmsCooldown((value) => (value > 1 ? value - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [smsCooldown]);

  const onSendCode = useCallback(async () => {
    const normalizedPhone = phone.trim();
    if (!isValidCnMobilePhone(normalizedPhone)) {
      setFormError("请输入正确的 11 位手机号码");
      return;
    }
    if (smsCooldown > 0 || isSendingCode) {
      return;
    }

    setFormError("");
    setIsSendingCode(true);
    try {
      await sendUserSmsCode({ phone: normalizedPhone });
      setSmsCooldown(SMS_COOLDOWN_SECONDS);
      showAppToast("验证码已发送", "success");
    } catch (error) {
      const message = formatV1RequestError(error, "验证码发送失败，请稍后重试");
      setFormError(message);
    } finally {
      setIsSendingCode(false);
    }
  }, [isSendingCode, phone, smsCooldown]);

  const onSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      const normalizedPhone = phone.trim();
      const normalizedCode = code.trim();

      if (!isValidCnMobilePhone(normalizedPhone)) {
        setFormError("请输入正确的 11 位手机号码");
        return;
      }
      if (!normalizedCode) {
        setFormError("请输入验证码");
        return;
      }

      setFormError("");
      setIsSubmitting(true);
      let scheduledReload = false;
      try {
        const {
          accessToken,
          refreshToken,
          tokenType,
          phone: profilePhone,
          apiKey,
        } = await loginWithSmsCode({
          phone: normalizedPhone,
          code: normalizedCode,
        });
        writeAppV1AuthTokenToLocalStorage(
          accessToken,
          tokenType,
          profilePhone,
          refreshToken,
        );
        writeAppV1ApiKeyToLocalStorage(apiKey ?? "");
        scheduledReload = true;
        scheduleReloadAfterLoginSuccess();
      } catch (error) {
        setFormError(formatV1RequestError(error, "登录失败，请稍后重试"));
      } finally {
        if (!scheduledReload) {
          setIsSubmitting(false);
        }
      }
    },
    [code, phone, scheduleReloadAfterLoginSuccess],
  );

  if (!open) {
    return null;
  }

  const smsButtonLabel =
    smsCooldown > 0 ? `${smsCooldown}秒后重试` : "获取验证码";

  return createPortal(
    <div className="home-entry-login-dialog" role="presentation">
      <button
        type="button"
        className="home-entry-login-dialog__backdrop"
        aria-label="关闭"
        disabled={isSubmitting}
        onClick={closeDialog}
      />
      <div
        className="home-entry-login-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="home-entry-login-dialog-title"
      >
        <div className="home-entry-login-dialog__banner" aria-hidden>
          <img
            className="home-entry-login-dialog__banner-image"
            src={loginTopImage}
            alt=""
            draggable={false}
          />
        </div>

        <form className="home-entry-login-dialog__form" onSubmit={onSubmit}>
          <h2
            id="home-entry-login-dialog-title"
            className="home-entry-login-dialog__title"
          >
            手机号登录
          </h2>

          <label className="home-entry-login-dialog__field">
            <span className="home-entry__sr-only">手机号码</span>
            <div className="home-entry-login-dialog__phone-wrap">
              <span className="home-entry-login-dialog__phone-prefix">+86</span>
              <input
                ref={phoneRef}
                className="home-entry-login-dialog__input home-entry-login-dialog__input--phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="请输入手机号码"
                value={phone}
                disabled={isSubmitting}
                onChange={(event) => {
                  setPhone(normalizeCnMobilePhoneInput(event.target.value));
                  if (formError) {
                    setFormError("");
                  }
                }}
              />
            </div>
          </label>

          <label className="home-entry-login-dialog__field">
            <span className="home-entry__sr-only">验证码</span>
            <div className="home-entry-login-dialog__code-wrap">
              <input
                className="home-entry-login-dialog__input home-entry-login-dialog__input--code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="请输入验证码"
                value={code}
                disabled={isSubmitting}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                  if (formError) {
                    setFormError("");
                  }
                }}
              />
              <button
                type="button"
                className="home-entry-login-dialog__sms-btn"
                disabled={isSubmitting || isSendingCode || smsCooldown > 0}
                onClick={() => void onSendCode()}
              >
                {isSendingCode ? "发送中..." : smsButtonLabel}
              </button>
            </div>
          </label>

          <div className="home-entry-login-dialog__error-slot">
            <p
              className={clsx(
                "home-entry-login-dialog__error",
                !formError && "home-entry-login-dialog__error--hidden",
              )}
              role={formError ? "alert" : undefined}
              aria-hidden={formError ? undefined : true}
            >
              {formError || "\u00a0"}
            </p>
          </div>

          <button
            type="submit"
            className="home-entry-login-dialog__submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? "登录中..." : "登录/注册"}
          </button>
        </form>
      </div>
    </div>,
    document.body,
  );
};
