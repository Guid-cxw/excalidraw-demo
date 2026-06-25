import clsx from "clsx";
import { useRef } from "react";

import "./ToolIcon.scss";

import { PenModeIcon } from "./icons";
import { instantTooltipPointerHandlers, useInstantTooltipAnchorCleanup } from "./Tooltip";

import type { ToolButtonSize } from "./ToolButton";

type PenModeIconProps = {
  title?: string;
  name?: string;
  checked: boolean;
  onChange?(): void;
  zenModeEnabled?: boolean;
  isMobile?: boolean;
  penDetected: boolean;
};

const DEFAULT_SIZE: ToolButtonSize = "medium";

export const PenModeButton = (props: PenModeIconProps) => {
  const labelRef = useRef<HTMLLabelElement>(null);

  useInstantTooltipAnchorCleanup(labelRef);

  if (!props.penDetected) {
    return null;
  }

  return (
    <label
      ref={labelRef}
      className={clsx(
        "ToolIcon ToolIcon__penMode",
        `ToolIcon_size_${DEFAULT_SIZE}`,
        {
          "is-mobile": props.isMobile,
        },
      )}
      {...instantTooltipPointerHandlers(props.title)}
    >
      <input
        className="ToolIcon_type_checkbox"
        type="checkbox"
        name={props.name}
        onChange={props.onChange}
        checked={props.checked}
        aria-label={props.title}
      />
      <div className="ToolIcon__icon">{PenModeIcon}</div>
    </label>
  );
};
