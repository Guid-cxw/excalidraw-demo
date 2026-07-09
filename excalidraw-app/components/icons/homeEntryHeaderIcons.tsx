import React from "react";

import type { IconProps } from "./types";

export const HomeHeaderGiftIcon: React.FC<IconProps> = ({
  size = 20,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden
    className={className}
  >
    <circle cx="4.3" cy="4.3" r="1.5" fill="#5AC8FA" opacity="0.9" />
    <circle cx="15.9" cy="3.7" r="1.2" fill="#0C69E3" opacity="0.36" />
    <path
      d="M14.45 5.15h1.9M15.4 4.2v1.9"
      stroke="#5AC8FA"
      strokeWidth="1.15"
      strokeLinecap="round"
    />
    <rect x="4.2" y="6.35" width="11.6" height="3.2" rx="1.6" fill="#0C69E3" />
    <path
      d="M5.15 9.05h9.7v6.15a2 2 0 0 1-2 2h-5.7a2 2 0 0 1-2-2V9.05Z"
      fill="#0C69E3"
    />
    <path
      d="M9.2 6.3c-1.02-.48-2.5-1.5-2.5-2.7 0-.93.73-1.6 1.7-1.6 1.07 0 1.77.84 2 2.22M10.8 6.3c1.02-.48 2.5-1.5 2.5-2.7 0-.93-.73-1.6-1.7-1.6-1.07 0-1.77.84-2 2.22"
      stroke="#0C69E3"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M10 7.05v10"
      stroke="#F4F9FF"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M5.7 9h8.6"
      stroke="#F4F9FF"
      strokeWidth="1.45"
      strokeLinecap="round"
    />
  </svg>
);

export const HomeHeaderQqIcon: React.FC<IconProps> = ({
  size = 24,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
    className={className}
  >
    <path
      d="M7.55 11.25v1.35A2.65 2.65 0 0 1 4.9 9.95 2.65 2.65 0 0 1 7.55 7.3v1.3M16.45 11.25v1.35a2.65 2.65 0 0 0 2.65-2.65 2.65 2.65 0 0 0-2.65-2.65v1.3"
      stroke="#1A1A1E"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8.1 9.85v-1.2a3.9 3.9 0 0 1 7.8 0v1.2M8.1 9.75v2.8a1.95 1.95 0 0 0 1.95 1.95h3.9a1.95 1.95 0 0 0 1.95-1.95v-2.8"
      stroke="#1A1A1E"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12 14.5v1.65"
      stroke="#1A1A1E"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <circle cx="12" cy="16.85" r="1.15" fill="#0C69E3" />
  </svg>
);
