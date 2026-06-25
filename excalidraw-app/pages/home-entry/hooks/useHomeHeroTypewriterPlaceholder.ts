import { useEffect, useRef, useState } from "react";

const PLACEHOLDER_PREFIX = "让清绘 ";

const TYPEWRITER_PHRASES = [
  "设计一张美丽的婚礼海报",
  "设计一个令人惊艳的标志",
  "生成一张国潮风城市宣传海报",
  "画一张高转化电商主图",
  "创作一段短视频分镜脚本",
  "制作一张品牌活动邀请函",
] as const;

const TYPE_INTERVAL_MS = 110;
const DELETE_INTERVAL_MS = 65;
const PAUSE_AFTER_TYPE_MS = 2600;
const PAUSE_AFTER_DELETE_MS = 500;

type AnimationPhase =
  | "typing"
  | "pauseAfterType"
  | "deleting"
  | "pauseAfterDelete";

type AnimationState = {
  phraseIndex: number;
  visibleLength: number;
  phase: AnimationPhase;
};

const INITIAL_ANIMATION_STATE: AnimationState = {
  phraseIndex: 0,
  visibleLength: 0,
  phase: "typing",
};

export const HOME_HERO_STATIC_PLACEHOLDER = `${PLACEHOLDER_PREFIX}${TYPEWRITER_PHRASES[0]}`;

function formatPlaceholder(phraseIndex: number, visibleLength: number): string {
  const phrase = TYPEWRITER_PHRASES[phraseIndex] ?? "";
  return `${PLACEHOLDER_PREFIX}${phrase.slice(0, visibleLength)}`;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function useHomeHeroTypewriterPlaceholder(active: boolean): string {
  const [text, setText] = useState(() => formatPlaceholder(0, 0));
  const activeRef = useRef(active);
  const animationStateRef = useRef<AnimationState>(INITIAL_ANIMATION_STATE);

  activeRef.current = active;

  useEffect(() => {
    if (!active) {
      return;
    }

    if (prefersReducedMotion()) {
      setText(HOME_HERO_STATIC_PLACEHOLDER);
      return;
    }

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const schedule = (delayMs: number) => {
      timeoutId = setTimeout(tick, delayMs);
    };

    const syncDisplay = (state: AnimationState) => {
      if (activeRef.current) {
        setText(formatPlaceholder(state.phraseIndex, state.visibleLength));
      }
    };

    const tick = () => {
      if (cancelled || !activeRef.current) {
        return;
      }

      const state = animationStateRef.current;
      const phrase = TYPEWRITER_PHRASES[state.phraseIndex] ?? "";

      switch (state.phase) {
        case "typing": {
          if (state.visibleLength < phrase.length) {
            state.visibleLength += 1;
            syncDisplay(state);
            schedule(TYPE_INTERVAL_MS);
            return;
          }
          state.phase = "pauseAfterType";
          schedule(PAUSE_AFTER_TYPE_MS);
          return;
        }
        case "pauseAfterType": {
          state.phase = "deleting";
          schedule(DELETE_INTERVAL_MS);
          return;
        }
        case "deleting": {
          if (state.visibleLength > 0) {
            state.visibleLength -= 1;
            syncDisplay(state);
            schedule(DELETE_INTERVAL_MS);
            return;
          }
          state.phase = "pauseAfterDelete";
          schedule(PAUSE_AFTER_DELETE_MS);
          return;
        }
        case "pauseAfterDelete": {
          state.phraseIndex =
            (state.phraseIndex + 1) % TYPEWRITER_PHRASES.length;
          state.visibleLength = 0;
          state.phase = "typing";
          syncDisplay(state);
          schedule(TYPE_INTERVAL_MS);
        }
      }
    };

    syncDisplay(animationStateRef.current);
    schedule(TYPE_INTERVAL_MS);

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
    };
  }, [active]);

  return text;
}
