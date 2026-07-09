import type { RefObject } from "react";
import { useCallback, useRef } from "react";

import {
  applyComposerDraftSync,
  applyComposerDraftSyncImePreview,
  shouldPreventComposerTextInput,
  type ComposerDraftSyncResult,
} from "../../lib";

export type ComposerDraftSyncStateUpdater = (
  result: ComposerDraftSyncResult,
) => void;

type UseComposerDraftSyncControlsParams = {
  composerRef: RefObject<HTMLDivElement | null>;
  savedComposerRangeRef: RefObject<Range | null>;
  applySyncResult: ComposerDraftSyncStateUpdater;
  hidePlaceholderDuringIme?: () => void;
  skipCaretScrollRef?: { current: boolean };
};

/** 输入区 DOM 同步、1000 字限制、IME 组字与 beforeinput 拦截（首页 / design-assistant 共用） */
export function useComposerDraftSyncControls({
  composerRef,
  savedComposerRangeRef,
  applySyncResult,
  hidePlaceholderDuringIme,
  skipCaretScrollRef,
}: UseComposerDraftSyncControlsParams) {
  const composerImeComposingRef = useRef(false);
  const composerDomMutatingRef = useRef(false);

  const syncDraftFromComposer = useCallback(
    (options?: { force?: boolean }) => {
      const el = composerRef.current;
      if (!el) {
        return undefined;
      }

      if (composerImeComposingRef.current && !options?.force) {
        hidePlaceholderDuringIme?.();
        applyComposerDraftSyncImePreview(el);
        return undefined;
      }

      composerDomMutatingRef.current = true;
      try {
        const result = applyComposerDraftSync(el, savedComposerRangeRef, {
          skipCaretScroll: skipCaretScrollRef?.current,
        });
        applySyncResult(result);
        return result;
      } finally {
        composerDomMutatingRef.current = false;
      }
    },
    [
      applySyncResult,
      composerRef,
      hidePlaceholderDuringIme,
      savedComposerRangeRef,
      skipCaretScrollRef,
    ],
  );

  const handleComposerBeforeInput = useCallback(
    (e: React.FormEvent<HTMLDivElement>) => {
      const composer = composerRef.current;
      if (!composer || composerImeComposingRef.current) {
        return;
      }
      if (
        !shouldPreventComposerTextInput(composer, e.nativeEvent as InputEvent)
      ) {
        return;
      }
      e.preventDefault();
    },
    [composerRef],
  );

  const handleComposerCompositionStart = useCallback(() => {
    composerImeComposingRef.current = true;
    hidePlaceholderDuringIme?.();
  }, [hidePlaceholderDuringIme]);

  const handleComposerCompositionEnd = useCallback(() => {
    composerImeComposingRef.current = false;
    syncDraftFromComposer({ force: true });
  }, [syncDraftFromComposer]);

  const handleComposerBlur = useCallback(() => {
    composerImeComposingRef.current = false;
    syncDraftFromComposer({ force: true });
  }, [syncDraftFromComposer]);

  return {
    composerImeComposingRef,
    composerDomMutatingRef,
    syncDraftFromComposer,
    handleComposerBeforeInput,
    handleComposerCompositionStart,
    handleComposerCompositionEnd,
    handleComposerBlur,
  };
}
