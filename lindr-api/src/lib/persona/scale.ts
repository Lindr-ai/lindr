/**
 * Helpers for converting between 0-1 and 0-100 personality score scales.
 */

export const SCORE_SCALE = 100;

export function toUnitScore(value: number): number {
  return value / SCORE_SCALE;
}

export function toPercentScore(value: number): number {
  return value * SCORE_SCALE;
}

type NumericScores<T> = { [K in keyof T]: number };

function scaleScores<T extends NumericScores<T>>(
  scores: T,
  scale: (value: number) => number
): T {
  const result = {} as T;

  for (const key in scores) {
    if (!Object.prototype.hasOwnProperty.call(scores, key)) {
      continue;
    }

    const typedKey = key as keyof T;
    result[typedKey] = scale(scores[typedKey]) as T[typeof typedKey];
  }

  return result;
}

export function toUnitScores<T extends NumericScores<T>>(scores: T): T {
  return scaleScores(scores, toUnitScore);
}

export function toPercentScores<T extends NumericScores<T>>(scores: T): T {
  return scaleScores(scores, toPercentScore);
}

type OptionalNumericScores<T> = { [K in keyof T]: number | undefined };

export function scaleOptionalScores<T extends OptionalNumericScores<T>>(
  scores: T,
  scale: (value: number) => number
): T {
  const result = {} as T;

  for (const key in scores) {
    if (!Object.prototype.hasOwnProperty.call(scores, key)) {
      continue;
    }

    const typedKey = key as keyof T;
    const value = scores[typedKey];
    result[typedKey] = (typeof value === 'number' ? scale(value) : value) as T[typeof typedKey];
  }

  return result;
}
