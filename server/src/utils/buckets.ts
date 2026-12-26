export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'] as const;
export type PredictionBucket = (typeof PREDICTION_BUCKETS)[number];

export function isValidBucket(value: string): value is PredictionBucket {
  return (PREDICTION_BUCKETS as readonly string[]).includes(value);
}

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function getBucketIndex(bucket: PredictionBucket): number {
  return PREDICTION_BUCKETS.indexOf(bucket);
}

export function scorePredictionBucket(predicted: PredictionBucket, actual: PredictionBucket): number {
  const diff = Math.abs(getBucketIndex(predicted) - getBucketIndex(actual));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}
