import clsx from "clsx";
import { useRef } from "react";

import "./ToolIcon.scss";

import { laserPointerToolIcon } from "./icons";
import { instantTooltipPointerHandlers, useInstantTooltipAnchorCleanup } from "./Tooltip";

import type { ToolButtonSize } from "./ToolButton";

type LaserPointerIconProps = {
  title?: string;
  name?: string;
  checked: boolean;
  onChange?(): void;
  isMobile?: boolean;
};

const DEFAULT_SIZE: ToolButtonSize = "small";

export const LaserPointerButton = (props: LaserPointerIconProps) => {
  const labelRef = useRef<HTMLLabelElement>(null);

  useInstantTooltipAnchorCleanup(labelRef);

  return (
    <label
      ref={labelRef}
      className={clsx(
        "ToolIcon ToolIcon__LaserPointer",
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
        data-testid="toolbar-LaserPointer"
      />
      <div className="ToolIcon__icon">{laserPointerToolIcon}</div>
    </label>
  );
};
