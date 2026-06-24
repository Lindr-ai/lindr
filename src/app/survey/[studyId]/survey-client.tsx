'use client';

import { useReducer, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LikertScale } from './likert-scale';
import { Instructions } from './instructions';
import type { SurveyState, SurveyAction, SampleRating } from './types';
import { DIMENSIONS } from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function createInitialRating(sampleId: string): SampleRating {
  return {
    sampleId,
    scores: {},
    confidence: 3,
    durationMs: 0,
  };
}

function surveyReducer(state: SurveyState, action: SurveyAction): SurveyState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, phase: 'loading', error: null };

    case 'SET_INSTRUCTIONS':
      return {
        ...state,
        phase: 'instructions',
        participantId: action.participantId,
        samples: action.samples,
        ratings: action.samples.map((s) => createInitialRating(s.sampleId)),
        currentIndex: 0,
      };

    case 'SET_ERROR':
      return { ...state, phase: 'error', error: action.error };

    case 'SET_ALREADY_COMPLETED':
      return { ...state, phase: 'already_completed' };

    case 'START_RATING':
      return {
        ...state,
        phase: 'rating',
        startTime: Date.now(),
        sampleStartTime: Date.now(),
      };

    case 'SET_SCORE': {
      const ratings = [...state.ratings];
      const current = { ...ratings[state.currentIndex] };
      current.scores = { ...current.scores, [action.dimension]: action.value };
      ratings[state.currentIndex] = current;
      return { ...state, ratings };
    }

    case 'SET_CONFIDENCE': {
      const ratings = [...state.ratings];
      const current = { ...ratings[state.currentIndex] };
      current.confidence = action.value;
      ratings[state.currentIndex] = current;
      return { ...state, ratings };
    }

    case 'NEXT_SAMPLE': {
      const ratings = [...state.ratings];
      const current = { ...ratings[state.currentIndex] };
      current.durationMs += Date.now() - (state.sampleStartTime || Date.now());
      ratings[state.currentIndex] = current;

      if (state.currentIndex >= state.samples.length - 1) {
        return { ...state, ratings, phase: 'submitting' };
      }

      return {
        ...state,
        ratings,
        currentIndex: state.currentIndex + 1,
        sampleStartTime: Date.now(),
      };
    }

    case 'PREV_SAMPLE': {
      if (state.currentIndex <= 0) return state;
      const ratings = [...state.ratings];
      const current = { ...ratings[state.currentIndex] };
      current.durationMs += Date.now() - (state.sampleStartTime || Date.now());
      ratings[state.currentIndex] = current;
      return {
        ...state,
        ratings,
        currentIndex: state.currentIndex - 1,
        sampleStartTime: Date.now(),
      };
    }

    case 'SET_SUBMITTING':
      return { ...state, phase: 'submitting' };

    case 'SET_COMPLETE':
      return { ...state, phase: 'complete', completionUrl: action.completionUrl };

    case 'RESTORE_PROGRESS':
      return {
        ...state,
        ratings: action.ratings,
        currentIndex: action.currentIndex,
        sampleStartTime: Date.now(),
      };

    default:
      return state;
  }
}

function formatElapsed(startTime: number | null): string {
  if (!startTime) return '0m 0s';
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const min = Math.floor(elapsed / 60);
  const sec = elapsed % 60;
  return `${min}m ${sec}s`;
}

function getStorageKey(studyId: string, participantId: string): string {
  return `survey_${studyId}_${participantId}`;
}

interface SurveyClientProps {
  studyId: string;
  prolificPid: string | null;
  isTest: boolean;
}

export function SurveyClient({ studyId, prolificPid, isTest }: SurveyClientProps) {
  const [state, dispatch] = useReducer(surveyReducer, {
    phase: 'loading',
    participantId: null,
    studyId,
    samples: [],
    ratings: [],
    currentIndex: 0,
    startTime: null,
    sampleStartTime: null,
    error: null,
    completionUrl: null,
  });

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [, forceUpdate] = useReducer((x: number) => x + 1, 0);

  // Timer to update elapsed display every second during rating phase
  useEffect(() => {
    if (state.phase === 'rating') {
      timerRef.current = setInterval(() => forceUpdate(), 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [state.phase]);

  // Assign participant on mount
  useEffect(() => {
    const isTestPid = prolificPid?.startsWith('test_') || isTest;
    if (!prolificPid && !isTestPid) {
      dispatch({ type: 'SET_ERROR', error: 'Please access this survey through Prolific.' });
      return;
    }

    const pid = prolificPid || `test_${Date.now()}`;

    async function assign() {
      try {
        const res = await fetch(
          `${API_URL}/api/v1/public/survey/${studyId}/assign?pid=${encodeURIComponent(pid)}`
        );

        if (res.status === 409) {
          dispatch({ type: 'SET_ALREADY_COMPLETED' });
          return;
        }

        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error || `Server error (${res.status})`);
        }

        const data = await res.json();
        dispatch({
          type: 'SET_INSTRUCTIONS',
          participantId: data.participantId,
          samples: data.samples,
        });

        // Restore progress from localStorage
        const key = getStorageKey(studyId, data.participantId);
        const saved = localStorage.getItem(key);
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            if (parsed.ratings && typeof parsed.currentIndex === 'number') {
              dispatch({
                type: 'RESTORE_PROGRESS',
                ratings: parsed.ratings,
                currentIndex: parsed.currentIndex,
              });
            }
          } catch {
            // Ignore corrupt localStorage data
          }
        }
      } catch (err) {
        dispatch({
          type: 'SET_ERROR',
          error: err instanceof Error ? err.message : 'Failed to load survey. Please try again.',
        });
      }
    }

    assign();
  }, [studyId, prolificPid, isTest]);

  // Save to localStorage helper
  const saveToLocalStorage = useCallback(() => {
    if (!state.participantId) return;
    const key = getStorageKey(studyId, state.participantId);
    localStorage.setItem(
      key,
      JSON.stringify({
        ratings: state.ratings,
        currentIndex: state.currentIndex,
        sampleStartTime: state.sampleStartTime,
      })
    );
  }, [studyId, state.participantId, state.ratings, state.currentIndex, state.sampleStartTime]);

  // Save progress on tab close
  useEffect(() => {
    if (state.phase !== 'rating') return;
    const handler = () => saveToLocalStorage();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [state.phase, saveToLocalStorage]);

  // Auto-save to server every 5 samples
  const saveProgressToServer = useCallback(async () => {
    if (!state.participantId) return;
    try {
      await fetch(`${API_URL}/api/v1/public/survey/${studyId}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId: state.participantId,
          ratings: state.ratings.slice(0, state.currentIndex),
        }),
      });
    } catch {
      // Progress save is best-effort
    }
  }, [studyId, state.participantId, state.ratings, state.currentIndex]);

  // Submit with retry
  const submitRatings = useCallback(async () => {
    dispatch({ type: 'SET_SUBMITTING' });

    const maxRetries = 3;
    const delays = [1000, 2000, 4000];

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(`${API_URL}/api/v1/public/survey/${studyId}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            participantId: state.participantId,
            ratings: state.ratings,
            totalDurationMs: state.startTime ? Date.now() - state.startTime : 0,
          }),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error || `Server error (${res.status})`);
        }

        const data = await res.json();

        // Clear localStorage on success
        if (state.participantId) {
          localStorage.removeItem(getStorageKey(studyId, state.participantId));
        }

        dispatch({ type: 'SET_COMPLETE', completionUrl: data.completionUrl || '' });
        return;
      } catch (err) {
        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
          continue;
        }
        dispatch({
          type: 'SET_ERROR',
          error: err instanceof Error ? err.message : 'Failed to submit survey. Please try again.',
        });
      }
    }
  }, [studyId, state.participantId, state.ratings, state.startTime]);

  // Trigger submit when phase transitions to submitting
  useEffect(() => {
    if (state.phase === 'submitting') {
      submitRatings();
    }
  }, [state.phase, submitRatings]);

  // Auto-redirect on complete
  useEffect(() => {
    if (state.phase === 'complete' && state.completionUrl) {
      const timer = setTimeout(() => {
        window.location.href = state.completionUrl!;
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [state.phase, state.completionUrl]);

  const handleNext = useCallback(() => {
    dispatch({ type: 'NEXT_SAMPLE' });
    saveToLocalStorage();

    // Auto-save to server every 5 samples
    if ((state.currentIndex + 1) % 5 === 0) {
      saveProgressToServer();
    }
  }, [state.currentIndex, saveToLocalStorage, saveProgressToServer]);

  const handlePrev = useCallback(() => {
    dispatch({ type: 'PREV_SAMPLE' });
  }, []);

  const currentRating = state.ratings[state.currentIndex];
  const currentSample = state.samples[state.currentIndex];
  const allDimensionsRated =
    currentRating && DIMENSIONS.every((dim) => currentRating.scores[dim.id] !== undefined);
  const isLastSample = state.currentIndex >= state.samples.length - 1;

  // --- Render phases ---

  if (state.phase === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-4">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto" />
          <p className="text-muted-foreground">Loading survey...</p>
        </div>
      </div>
    );
  }

  if (state.phase === 'error') {
    return (
      <div className="flex items-center justify-center min-h-screen px-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="text-destructive">Error</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">{state.error}</p>
            <Button
              onClick={() => window.location.reload()}
              variant="outline"
              className="w-full"
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (state.phase === 'already_completed') {
    return (
      <div className="flex items-center justify-center min-h-screen px-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Already Completed</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              You have already completed this survey. Thank you for your participation.
            </p>
            <Button
              onClick={() => window.history.back()}
              variant="outline"
              className="w-full"
            >
              Go Back
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (state.phase === 'instructions') {
    return <Instructions onStart={() => dispatch({ type: 'START_RATING' })} />;
  }

  if (state.phase === 'submitting') {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-4">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto" />
          <p className="text-muted-foreground">Submitting your ratings...</p>
        </div>
      </div>
    );
  }

  if (state.phase === 'complete') {
    return (
      <div className="flex items-center justify-center min-h-screen px-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Thank You!</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              Thank you for completing this survey! Your responses have been recorded.
            </p>
            {state.completionUrl && (
              <>
                <p className="text-sm text-muted-foreground">
                  You will be redirected to Prolific in a few seconds...
                </p>
                <Button asChild className="w-full">
                  <a href={state.completionUrl}>Return to Prolific</a>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Rating phase
  const progressPercent = ((state.currentIndex + 1) / state.samples.length) * 100;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Sample {state.currentIndex + 1} of {state.samples.length}
          </span>
          <span>{formatElapsed(state.startTime)}</span>
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Text sample */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Text Sample</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-base leading-relaxed whitespace-pre-wrap">
            {currentSample?.textContent}
          </p>
        </CardContent>
      </Card>

      {/* Rating scales */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rate this text on each dimension</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          {DIMENSIONS.map((dim) => (
            <LikertScale
              key={dim.id}
              dimension={dim}
              value={currentRating?.scores[dim.id]}
              onChange={(value) =>
                dispatch({ type: 'SET_SCORE', dimension: dim.id, value })
              }
            />
          ))}

          {/* Confidence slider */}
          <div className="pt-4 mt-4 border-t">
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium text-sm">Overall Confidence</span>
              <span className="text-sm text-muted-foreground">
                {currentRating?.confidence || 3} / 5
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground shrink-0">Low</span>
              <div className="flex gap-2 flex-1 justify-center">
                {[1, 2, 3, 4, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => dispatch({ type: 'SET_CONFIDENCE', value: val })}
                    className={`
                      w-10 h-10 rounded-full text-sm font-medium transition-all
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2
                      ${
                        currentRating?.confidence === val
                          ? 'bg-primary text-primary-foreground shadow-sm scale-110'
                          : 'bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground'
                      }
                    `}
                  >
                    {val}
                  </button>
                ))}
              </div>
              <span className="text-xs text-muted-foreground shrink-0">High</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Navigation buttons */}
      <div className="flex gap-3">
        <Button
          variant="outline"
          onClick={handlePrev}
          disabled={state.currentIndex === 0}
          className="flex-1"
        >
          Previous
        </Button>
        <Button
          onClick={handleNext}
          disabled={!allDimensionsRated}
          className="flex-1"
        >
          {isLastSample ? 'Submit' : 'Next'}
        </Button>
      </div>
    </div>
  );
}
