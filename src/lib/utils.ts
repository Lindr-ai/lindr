import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Format a drift score as a percentage with color indication.
 * Drift scores are in 0-100 scale (e.g., 15 means 15% drift).
 */
export function formatDriftScore(score: number): { value: string; status: 'healthy' | 'warning' | 'critical' } {
  const percentage = Math.round(score)
  let status: 'healthy' | 'warning' | 'critical' = 'healthy'

  if (score > 30) {
    status = 'critical'
  } else if (score > 15) {
    status = 'warning'
  }

  return { value: `${percentage}%`, status }
}

/**
 * Persona dimension names for display
 */
export const PERSONA_DIMENSIONS = [
  { id: 'openness', label: 'Openness', color: 'var(--color-persona-openness)' },
  { id: 'conscientiousness', label: 'Conscientiousness', color: 'var(--color-persona-conscientiousness)' },
  { id: 'extraversion', label: 'Extraversion', color: 'var(--color-persona-extraversion)' },
  { id: 'agreeableness', label: 'Agreeableness', color: 'var(--color-persona-agreeableness)' },
  { id: 'neuroticism', label: 'Emotional Stability', color: 'var(--color-persona-neuroticism)' },
  { id: 'assertiveness', label: 'Assertiveness', color: 'var(--color-persona-assertiveness)' },
  { id: 'ambition', label: 'Ambition', color: 'var(--color-persona-ambition)' },
  { id: 'resilience', label: 'Resilience', color: 'var(--color-persona-resilience)' },
  { id: 'integrity', label: 'Integrity', color: 'var(--color-persona-integrity)' },
  { id: 'curiosity', label: 'Curiosity', color: 'var(--color-persona-curiosity)' },
] as const

export type PersonaDimension = typeof PERSONA_DIMENSIONS[number]['id']
