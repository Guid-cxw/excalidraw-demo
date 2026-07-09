import { atom } from "../../app-jotai";

/** 当前处于编辑态的 MD 块 element id；双击进入，失焦提交后清空 */
export const canvasMdEditElementIdAtom = atom<string | null>(null);
