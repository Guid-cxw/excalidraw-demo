export type HbModelPreferenceTab = "image" | "video";

export type HbGenerationOptionsModelScope = {
  type: HbModelPreferenceTab;
  model: string;
  imageSize: string;
  videoSize: string;
  resolution: string;
  time: number;
};

type HbValueOptionLike = {
  value: string;
};

type HbDurationOptionLike = {
  value: number;
};

export type HbModelSkillLike = {
  value: string;
  aspectRatioOptions: readonly HbValueOptionLike[];
  resolutionOptions: readonly HbValueOptionLike[];
  durationOptions: readonly HbDurationOptionLike[];
};

export function activeGenerationSize(
  options: Pick<
    HbGenerationOptionsModelScope,
    "type" | "imageSize" | "videoSize"
  >,
): string {
  return options.type === "video" ? options.videoSize : options.imageSize;
}

export function skillsForMediaTypeFromLists<T extends HbModelSkillLike>(
  type: HbModelPreferenceTab,
  imageSkills: readonly T[],
  videoSkills: readonly T[],
): readonly T[] {
  return type === "video" ? videoSkills : imageSkills;
}

export function findSkillForMediaTypeFromLists<T extends HbModelSkillLike>(
  type: HbModelPreferenceTab,
  model: string,
  imageSkills: readonly T[],
  videoSkills: readonly T[],
): T | undefined {
  return skillsForMediaTypeFromLists(type, imageSkills, videoSkills).find(
    (skill) => skill.value === model,
  );
}

export function resolveSkillModelForMediaTypeFromLists(
  type: HbModelPreferenceTab,
  current: string,
  imageSkills: readonly HbModelSkillLike[],
  videoSkills: readonly HbModelSkillLike[],
): string {
  const skills = skillsForMediaTypeFromLists(type, imageSkills, videoSkills);
  return skills.some((skill) => skill.value === current)
    ? current
    : skills[0]?.value ?? "";
}

export function resolveAspectRatioSizeForMediaTypeFromLists(
  type: HbModelPreferenceTab,
  model: string,
  current: string,
  imageSkills: readonly HbModelSkillLike[],
  videoSkills: readonly HbModelSkillLike[],
): string {
  const options =
    findSkillForMediaTypeFromLists(type, model, imageSkills, videoSkills)
      ?.aspectRatioOptions ?? [];
  if (options.length === 0) {
    return current;
  }
  return options.some((option) => option.value === current)
    ? current
    : options[0]!.value;
}

export function resolveResolutionForMediaTypeFromLists(
  type: HbModelPreferenceTab,
  model: string,
  current: string,
  imageSkills: readonly HbModelSkillLike[],
  videoSkills: readonly HbModelSkillLike[],
): string {
  const options =
    findSkillForMediaTypeFromLists(type, model, imageSkills, videoSkills)
      ?.resolutionOptions ?? [];
  if (options.length === 0) {
    return current;
  }
  return options.some((option) => option.value === current)
    ? current
    : options[0]!.value;
}

export function resolveDurationForMediaTypeFromLists(
  type: HbModelPreferenceTab,
  model: string,
  current: number,
  imageSkills: readonly HbModelSkillLike[],
  videoSkills: readonly HbModelSkillLike[],
): number {
  if (type !== "video") {
    return current;
  }
  const options =
    findSkillForMediaTypeFromLists(type, model, imageSkills, videoSkills)
      ?.durationOptions ?? [];
  if (options.length === 0) {
    return current;
  }
  return options.some((option) => option.value === current)
    ? current
    : options[0]!.value;
}

export function patchGenerationSizeForMediaTypeFromLists<
  T extends Pick<HbGenerationOptionsModelScope, "imageSize" | "videoSize">,
>(
  type: HbModelPreferenceTab,
  model: string,
  size: string,
  prev: T,
  imageSkills: readonly HbModelSkillLike[],
  videoSkills: readonly HbModelSkillLike[],
): T {
  const validated = resolveAspectRatioSizeForMediaTypeFromLists(
    type,
    model,
    size,
    imageSkills,
    videoSkills,
  );
  return (
    type === "video"
      ? { ...prev, videoSize: validated }
      : { ...prev, imageSize: validated }
  ) as T;
}

export function normalizeGenerationOptionsForModelScopeFromLists<
  T extends HbGenerationOptionsModelScope,
>(
  options: T,
  imageSkills: readonly HbModelSkillLike[],
  videoSkills: readonly HbModelSkillLike[],
): T {
  const model = resolveSkillModelForMediaTypeFromLists(
    options.type,
    options.model,
    imageSkills,
    videoSkills,
  );
  const size = resolveAspectRatioSizeForMediaTypeFromLists(
    options.type,
    model,
    activeGenerationSize(options),
    imageSkills,
    videoSkills,
  );
  const resolution = resolveResolutionForMediaTypeFromLists(
    options.type,
    model,
    options.resolution,
    imageSkills,
    videoSkills,
  );
  const time = resolveDurationForMediaTypeFromLists(
    options.type,
    model,
    options.time,
    imageSkills,
    videoSkills,
  );

  const sizePatch =
    options.type === "video" ? { videoSize: size } : { imageSize: size };

  return {
    ...options,
    ...sizePatch,
    model,
    resolution,
    time,
  };
}
