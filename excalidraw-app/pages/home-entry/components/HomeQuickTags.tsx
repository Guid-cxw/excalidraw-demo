import React, { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  NEW_CONVERSATION_WELCOME_CARDS,
  submitHomeEntryToCanvasWithToast,
} from "../../../lib";
import {
  HomeQuickTagEcommerceIcon,
  HomeQuickTagPhotoIcon,
  HomeQuickTagPosterIcon,
  HomeQuickTagVideoIcon,
} from "../../../components/icons";

const QUICK_TAGS = [
  {
    label: "海报宣传",
    icon: HomeQuickTagPosterIcon,
    prompt:
      NEW_CONVERSATION_WELCOME_CARDS[2]?.prompt ??
      "给品牌生成一个现代简约宣传海报",
  },
  {
    label: "电商营销",
    icon: HomeQuickTagEcommerceIcon,
    prompt: "电商产品主图与促销海报，高转化视觉",
  },
  {
    label: "摄影写真",
    icon: HomeQuickTagPhotoIcon,
    prompt: NEW_CONVERSATION_WELCOME_CARDS[0]?.prompt ?? "摄影写真风格人像",
  },
  {
    label: "视频创作",
    icon: HomeQuickTagVideoIcon,
    prompt: "短视频创意分镜与封面设计",
  },
] as const;

export const HomeQuickTags: React.FC = () => {
  const navigate = useNavigate();
  const [submittingLabel, setSubmittingLabel] = useState<string | null>(null);

  const handleTagClick = useCallback(
    async (tag: typeof QUICK_TAGS[number]) => {
      if (submittingLabel) {
        return;
      }
      setSubmittingLabel(tag.label);
      try {
        await submitHomeEntryToCanvasWithToast(navigate, {
          composerSegments: [{ type: "text", text: tag.prompt }],
          model: NEW_CONVERSATION_WELCOME_CARDS[0]?.model,
        });
      } finally {
        setSubmittingLabel(null);
      }
    },
    [navigate, submittingLabel],
  );

  return (
    <div
      className="home-entry-quick-tags home-entry-quick-tags--pills-hidden"
      aria-hidden
    >
      {QUICK_TAGS.map((tag) => {
        const Icon = tag.icon;
        return (
          <button
            key={tag.label}
            type="button"
            className="home-entry-quick-tags__pill"
            disabled={submittingLabel !== null}
            onClick={() => void handleTagClick(tag)}
          >
            <span className="home-entry-quick-tags__icon" aria-hidden>
              <Icon size={18} />
            </span>
            <span className="home-entry-quick-tags__label">{tag.label}</span>
          </button>
        );
      })}
    </div>
  );
};
