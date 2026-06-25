import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FC,
  type MouseEvent,
  type WheelEvent,
} from "react";

import { Tooltip } from "@excalidraw/excalidraw/components/Tooltip";

import {
  ImageAdjustPanelCloseIcon,
  ImageAdjustPanelColorTabIcon,
  ImageAdjustPanelDetailsTabIcon,
  ImageAdjustPanelEffectsTabIcon,
  ImageAdjustPanelLightTabIcon,
  ImageAdjustPanelResetIcon,
} from "../../icons";

import {
  IMAGE_ADJUST_PANEL_SLIDERS,
  IMAGE_ADJUST_TABS,
  computeSliderTrackFill,
  createDefaultImageAdjustValues,
  getImageAdjustSliderBounds,
  IMAGE_ADJUST_COLOR_TRACK_CSS_VARS,
  IMAGE_ADJUST_PANEL_TOOLTIP_Z_INDEX,
  isImageAdjustValuesDefault,
  type ImageAdjustSliderDef,
  type ImageAdjustTab,
  type ImageAdjustValues,
} from "../../../lib/design-assistant/imageAdjustPanel";

import "./ImageAdjustPanel.scss";

const TAB_TOOLTIP_WRAP_STYLE: CSSProperties = {
  flex: "1 1 0",
  minWidth: 0,
  display: "flex",
};

const TAB_ICONS: Record<ImageAdjustTab, FC> = {
  light: ImageAdjustPanelLightTabIcon,
  color: ImageAdjustPanelColorTabIcon,
  details: ImageAdjustPanelDetailsTabIcon,
  effects: ImageAdjustPanelEffectsTabIcon,
};

type ImageAdjustSliderRowProps = {
  def: ImageAdjustSliderDef;
  value: number;
  onChange: (key: string, value: number) => void;
};

function ImageAdjustSliderRow({
  def,
  value,
  onChange,
}: ImageAdjustSliderRowProps) {
  const { min, max } = getImageAdjustSliderBounds(def.range);
  const isGradientTrack = def.track === "temperature" || def.track === "tint";
  const gradientTrackClass =
    def.track === "temperature"
      ? "image-adjust-panel__range-track-base--temperature"
      : def.track === "tint"
      ? "image-adjust-panel__range-track-base--tint"
      : "";
  const { leftPercent, widthPercent } = computeSliderTrackFill(value, min, max);

  return (
    <div className="image-adjust-panel__slider">
      <div className="image-adjust-panel__slider-head">
        <span className="image-adjust-panel__slider-label">{def.label}</span>
        <span className="image-adjust-panel__slider-value">{value}</span>
      </div>
      <div
        className={`image-adjust-panel__range-wrap${
          isGradientTrack ? " image-adjust-panel__range-wrap--gradient" : ""
        }`}
      >
        <div className="image-adjust-panel__range-track" aria-hidden>
          <div
            className={`image-adjust-panel__range-track-base${
              gradientTrackClass ? ` ${gradientTrackClass}` : ""
            }`}
          />
          {widthPercent > 0 ? (
            <div
              className="image-adjust-panel__range-track-fill"
              style={{
                left: `${leftPercent}%`,
                width: `${widthPercent}%`,
              }}
            />
          ) : null}
        </div>
        <input
          type="range"
          className="image-adjust-panel__range"
          min={min}
          max={max}
          step={1}
          value={value}
          aria-label={def.label}
          onChange={(e) => onChange(def.key, Number(e.target.value))}
          onPointerDown={(e) => e.stopPropagation()}
        />
      </div>
    </div>
  );
}

export type ImageAdjustPanelProps = {
  style: CSSProperties;
  values: ImageAdjustValues;
  onValuesChange: (next: ImageAdjustValues) => void;
  onRequestClose: () => void;
};

/** 阻止滚轮冒泡到画布，避免缩放抢事件导致列表无法滚动 */
const stopWheelPropagation = (e: WheelEvent<HTMLElement>) => {
  e.stopPropagation();
};

export const ImageAdjustPanel = forwardRef<
  HTMLDivElement,
  ImageAdjustPanelProps
>(({ style, values, onValuesChange, onRequestClose }, ref) => {
  const [activeTab, setActiveTab] = useState<ImageAdjustTab>("light");
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const showReset = !isImageAdjustValuesDefault(values);

  const setSliderValue = useCallback(
    (key: string, value: number) => {
      onValuesChange({ ...values, [key]: value });
    },
    [onValuesChange, values],
  );

  const handleReset = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      onValuesChange(createDefaultImageAdjustValues());
    },
    [onValuesChange],
  );

  const sliders = IMAGE_ADJUST_PANEL_SLIDERS[activeTab];

  useEffect(() => {
    scrollBodyRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  return (
    <div
      ref={ref}
      className="image-adjust-panel"
      role="dialog"
      aria-labelledby="image-adjust-panel-title"
      style={{ ...style, ...IMAGE_ADJUST_COLOR_TRACK_CSS_VARS }}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={stopWheelPropagation}
    >
      <div className="image-adjust-panel__frame">
        <div className="image-adjust-panel__chrome">
          <div className="image-adjust-panel__header">
            <h2
              id="image-adjust-panel-title"
              className="image-adjust-panel__title"
            >
              调整
            </h2>
            <div className="image-adjust-panel__header-actions">
              {showReset ? (
                <Tooltip
                  label="重置"
                  position="top"
                  zIndex={IMAGE_ADJUST_PANEL_TOOLTIP_Z_INDEX}
                >
                  <button
                    type="button"
                    className="image-adjust-panel__header-btn"
                    aria-label="重置"
                    onClick={handleReset}
                  >
                    <ImageAdjustPanelResetIcon />
                  </button>
                </Tooltip>
              ) : null}
              <Tooltip
                label="关闭"
                position="top"
                zIndex={IMAGE_ADJUST_PANEL_TOOLTIP_Z_INDEX}
              >
                <button
                  type="button"
                  className="image-adjust-panel__header-btn"
                  aria-label="关闭"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestClose();
                  }}
                >
                  <ImageAdjustPanelCloseIcon />
                </button>
              </Tooltip>
            </div>
          </div>

          <div
            className="image-adjust-panel__tabs"
            role="tablist"
            aria-label="调整分类"
          >
            {IMAGE_ADJUST_TABS.map((tab) => {
              const TabIcon = TAB_ICONS[tab.id];
              const isActive = activeTab === tab.id;
              return (
                <Tooltip
                  key={tab.id}
                  label={tab.label}
                  position="top"
                  zIndex={IMAGE_ADJUST_PANEL_TOOLTIP_Z_INDEX}
                  style={TAB_TOOLTIP_WRAP_STYLE}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={tab.label}
                    className={`image-adjust-panel__tab${
                      isActive ? " image-adjust-panel__tab--active" : ""
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTab(tab.id);
                    }}
                  >
                    <TabIcon />
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </div>

        <div
          ref={scrollBodyRef}
          className="image-adjust-panel__scroll"
          role="tabpanel"
          aria-label={IMAGE_ADJUST_TABS.find((t) => t.id === activeTab)?.label}
          onWheel={stopWheelPropagation}
        >
          <div className="image-adjust-panel__slider-list">
            {sliders.map((def) => (
              <ImageAdjustSliderRow
                key={def.key}
                def={def}
                value={values[def.key] ?? 0}
                onChange={setSliderValue}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});
