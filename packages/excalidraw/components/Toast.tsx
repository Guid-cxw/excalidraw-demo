import { useCallback, useEffect, useRef } from "react";

import "./Toast.scss";

import { inferToastVariant, toastMessageToText } from "./toastUtils";

import type { CSSProperties, ReactNode } from "react";
import type { ToastVariant } from "./toastUtils";

export type { ToastVariant } from "./toastUtils";

const DEFAULT_TOAST_TIMEOUT = 5000;

const ToastSuccessIcon = () => (
  <svg
    className="Toast__icon-svg"
    width="20"
    height="20"
    viewBox="0 0 20 20"
    aria-hidden
  >
    <circle cx="10" cy="10" r="10" fill="#fff" />
    <path
      d="M6 10.2 8.6 12.8 14 7.4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ToastWarningIcon = () => (
  <svg
    className="Toast__icon-svg"
    width="20"
    height="20"
    viewBox="0 0 20 20"
    aria-hidden
  >
    <circle cx="10" cy="10" r="10" fill="#fff" />
    <path
      d="M10 5.5v5.2M10 13.8h.01"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

const ToastErrorIcon = () => (
  <svg
    className="Toast__icon-svg"
    width="20"
    height="20"
    viewBox="0 0 20 20"
    aria-hidden
  >
    <circle cx="10" cy="10" r="10" fill="#fff" />
    <path
      d="M7 7l6 6M13 7l-6 6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

const ToastInfoIcon = () => <ToastSuccessIcon />;

const ToastVariantIcon = ({ variant }: { variant: ToastVariant }) => {
  switch (variant) {
    case "warning":
      return <ToastWarningIcon />;
    case "error":
      return <ToastErrorIcon />;
    case "info":
      return <ToastInfoIcon />;
    default:
      return <ToastSuccessIcon />;
  }
};

const ProgressBar = ({ progress }: { progress: number }) => (
  <div className="Toast__progress-bar">
    <div
      className="Toast__progress-bar-fill"
      style={{
        width: `${Math.min(100, Math.round(progress * 100))}%`,
      }}
    />
  </div>
);

const ToastComponent = ({
  message,
  onClose,
  closable = false,
  variant,
  // To prevent autoclose, pass duration as Infinity
  duration = DEFAULT_TOAST_TIMEOUT,
  style,
}: {
  message: ReactNode;
  onClose: () => void;
  closable?: boolean;
  variant?: ToastVariant;
  duration?: number;
  style?: CSSProperties;
}) => {
  const timerRef = useRef<number>(0);
  const shouldAutoClose = duration !== Infinity;
  const resolvedVariant =
    variant ?? inferToastVariant(toastMessageToText(message));

  const scheduleTimeout = useCallback(() => {
    if (!shouldAutoClose) {
      return;
    }
    timerRef.current = window.setTimeout(() => onClose(), duration);
  }, [onClose, duration, shouldAutoClose]);

  useEffect(() => {
    if (!shouldAutoClose) {
      return;
    }
    scheduleTimeout();
    return () => clearTimeout(timerRef.current);
  }, [scheduleTimeout, message, duration, shouldAutoClose]);

  const onMouseEnter = shouldAutoClose
    ? () => clearTimeout(timerRef?.current)
    : undefined;
  const onMouseLeave = shouldAutoClose ? scheduleTimeout : undefined;

  return (
    <div
      className={`Toast Toast--${resolvedVariant}`}
      role="status"
      data-closable={closable ? "true" : undefined}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={style}
    >
      <span className="Toast__icon" aria-hidden>
        <ToastVariantIcon variant={resolvedVariant} />
      </span>
      <div className="Toast__message">{message}</div>
    </div>
  );
};

export const Toast = Object.assign(ToastComponent, { ProgressBar });
