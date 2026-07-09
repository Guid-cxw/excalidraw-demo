const SEEDANCE_20_MODEL = "Seedance-2.0";
const SEEDANCE_20_FAST_MODEL = "seedance-2.0-fast";
const SEEDANCE_20_MINI_MODEL = "seedance-2.0-mini";
const DEFAULT_VIDEO_RESOLUTION_KEY = "__default";

type VideoCreditBySeconds = Readonly<Record<number, number>>;
type VideoCreditByResolution = Readonly<Record<string, VideoCreditBySeconds>>;

const COMPOSER_VIDEO_MODEL_CREDIT: Readonly<
  Record<string, VideoCreditByResolution>
> = {
  [SEEDANCE_20_MODEL.toLowerCase()]: {
    "4K": {
      4: 6066,
      5: 7581,
      6: 9096,
      7: 10614,
      8: 12129,
      9: 13647,
      10: 15162,
      11: 16677,
      12: 18195,
      13: 19710,
      14: 21228,
      15: 22743,
    },
    "1080P": {
      4: 2976,
      5: 3720,
      6: 4461,
      7: 5205,
      8: 5949,
      9: 6693,
      10: 7437,
      11: 8181,
      12: 8925,
      13: 9669,
      14: 10413,
      15: 11157,
    },
    "720P": {
      4: 1194,
      5: 1491,
      6: 1788,
      7: 2088,
      8: 2385,
      9: 2685,
      10: 2982,
      11: 3279,
      12: 3579,
      13: 3876,
      14: 4176,
      15: 4473,
    },
  },
  [SEEDANCE_20_FAST_MODEL.toLowerCase()]: {
    "720P": {
      4: 960,
      5: 1200,
      6: 1437,
      7: 1677,
      8: 1917,
      9: 2160,
      10: 2397,
      11: 2637,
      12: 2877,
      13: 3117,
      14: 3357,
      15: 3597,
    },
  },
  [SEEDANCE_20_MINI_MODEL.toLowerCase()]: {
    "720P": {
      4: 597,
      5: 747,
      6: 894,
      7: 1044,
      8: 1194,
      9: 1341,
      10: 1491,
      11: 1641,
      12: 1788,
      13: 1938,
      14: 2088,
      15: 2238,
    },
  },
};

function lookupVideoCreditByDuration(
  table: VideoCreditBySeconds,
  time: number,
): number | null {
  if (table[time] != null) {
    return table[time]!;
  }
  const durations = Object.keys(table)
    .map(Number)
    .sort((a, b) => a - b);
  if (durations.length === 0) {
    return null;
  }
  let matched = durations[0]!;
  for (const duration of durations) {
    if (time >= duration) {
      matched = duration;
    }
  }
  return table[matched] ?? null;
}

export function computeVideoModelCreditCost(
  model: string,
  resolution: string,
  time: number,
): number | null {
  const tableByResolution =
    COMPOSER_VIDEO_MODEL_CREDIT[model.trim().toLowerCase()];
  if (tableByResolution == null) {
    return null;
  }
  const normalizedResolution = resolution
    .trim()
    .toUpperCase()
    .replace(/\s/g, "");
  const table =
    tableByResolution[normalizedResolution] ??
    tableByResolution[DEFAULT_VIDEO_RESOLUTION_KEY] ??
    (Object.keys(tableByResolution).length === 1
      ? tableByResolution[Object.keys(tableByResolution)[0]!]
      : null);

  return table != null ? lookupVideoCreditByDuration(table, time) : null;
}
