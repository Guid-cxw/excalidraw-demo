import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type UseCanvasElementTitleEditOptions = {
  title: string;
  /** 为 false 时退出编辑（如元素取消选中） */
  active?: boolean;
  onCommit: (draftTitle: string) => void;
  /** 编辑过程中 draft 变更（如生成器标题草稿同步） */
  onDraftChange?: (draftTitle: string) => void;
};

export function useCanvasElementTitleEdit({
  title,
  active = true,
  onCommit,
  onDraftChange,
}: UseCanvasElementTitleEditOptions) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitleState] = useState("");
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurCommitRef = useRef(false);

  const setDraftTitle = useCallback(
    (value: string) => {
      setDraftTitleState(value);
      onDraftChange?.(value);
    },
    [onDraftChange],
  );

  const exitTitleEdit = useCallback(() => {
    setEditingTitle(false);
  }, []);

  const commitTitle = useCallback(() => {
    if (!active) {
      exitTitleEdit();
      return;
    }
    onCommit(draftTitle);
    exitTitleEdit();
  }, [active, draftTitle, exitTitleEdit, onCommit]);

  const cancelTitleEdit = useCallback(() => {
    skipBlurCommitRef.current = true;
    exitTitleEdit();
  }, [exitTitleEdit]);

  const beginTitleEdit = useCallback(() => {
    if (!active) {
      return;
    }
    setDraftTitleState(title);
    onDraftChange?.(title);
    setEditingTitle(true);
  }, [active, onDraftChange, title]);

  useLayoutEffect(() => {
    if (!editingTitle) {
      return;
    }
    const input = titleInputRef.current;
    if (!input) {
      return;
    }
    input.focus();
    input.select();
  }, [editingTitle]);

  useEffect(() => {
    if (!active) {
      setEditingTitle(false);
    }
  }, [active]);

  return {
    editingTitle,
    draftTitle,
    setDraftTitle,
    titleInputRef,
    skipBlurCommitRef,
    beginTitleEdit,
    commitTitle,
    cancelTitleEdit,
    exitTitleEdit,
  };
}
