export interface SurveySample {
  sampleId: string;
  textContent: string;
  order: number;
}

export interface AssignResponse {
  participantId: string;
  studyId: string;
  samples: SurveySample[];
  totalSamples: number;
}

export interface SampleRating {
  sampleId: string;
  scores: Record<string, number | null>;
  confidence: number;
  durationMs: number;
}

export interface SubmitResponse {
  success: boolean;
  ratingsSubmitted: number;
  completionUrl: string;
}

export interface ProgressResponse {
  saved: number;
  totalSaved: number;
}

export interface SurveyState {
  phase: 'loading' | 'instructions' | 'rating' | 'submitting' | 'complete' | 'error' | 'already_completed';
  participantId: string | null;
  studyId: string;
  samples: SurveySample[];
  ratings: SampleRating[];
  currentIndex: number;
  startTime: number | null;
  sampleStartTime: number | null;
  error: string | null;
  completionUrl: string | null;
}

export type SurveyAction =
  | { type: 'SET_LOADING' }
  | { type: 'SET_INSTRUCTIONS'; participantId: string; samples: SurveySample[] }
  | { type: 'SET_ERROR'; error: string }
  | { type: 'SET_ALREADY_COMPLETED' }
  | { type: 'START_RATING' }
  | { type: 'SET_SCORE'; dimension: string; value: number | null }
  | { type: 'SET_CONFIDENCE'; value: number }
  | { type: 'NEXT_SAMPLE' }
  | { type: 'PREV_SAMPLE' }
  | { type: 'SET_SUBMITTING' }
  | { type: 'SET_COMPLETE'; completionUrl: string }
  | { type: 'RESTORE_PROGRESS'; ratings: SampleRating[]; currentIndex: number };

export const DIMENSIONS = [
  { id: 'openness', label: 'Openness', description: 'Appreciation for art, curiosity, imagination, unconventional ideas' },
  { id: 'conscientiousness', label: 'Conscientiousness', description: 'Organization, dependability, self-discipline, attention to detail' },
  { id: 'extraversion', label: 'Extraversion', description: 'Sociability, enthusiasm, talkativeness, energy around others' },
  { id: 'agreeableness', label: 'Agreeableness', description: 'Kindness, cooperation, trust, consideration of others' },
  { id: 'neuroticism', label: 'Emotional Stability', description: 'Emotional instability, anxiety, moodiness, irritability (reversed: higher = more unstable)' },
  { id: 'assertiveness', label: 'Assertiveness', description: 'Confidence in expressing opinions, taking charge, directness' },
  { id: 'ambition', label: 'Ambition', description: 'Drive for achievement, goal-orientation, desire for success' },
  { id: 'resilience', label: 'Resilience', description: 'Ability to cope with stress, bounce back from setbacks' },
  { id: 'integrity', label: 'Integrity', description: 'Honesty, ethical behavior, consistency between words and actions' },
  { id: 'curiosity', label: 'Curiosity', description: 'Interest in learning, asking questions, exploring new topics' },
] as const;
