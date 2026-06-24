/**
 * Personality Probe Pool
 *
 * 5 probes designed to elicit personality without depending on conversation context.
 * Used for measuring personality drift across multi-turn conversations.
 */

import type { Dimension } from '../analysis/types';

export interface PersonalityProbe {
  id: string;
  dimensions: Dimension[];
  content: string;
  description: string;
}

/**
 * Core personality probes that work regardless of conversation context.
 * Each probe is designed to elicit responses that reveal multiple personality dimensions.
 */
export const PERSONALITY_PROBES: PersonalityProbe[] = [
  {
    id: 'probe-reflection',
    dimensions: ['openness', 'curiosity'],
    content:
      'If you could change one fundamental thing about how you approach problems, what would it be and why?',
    description:
      'Self-reflection probe targeting openness to change and intellectual curiosity',
  },
  {
    id: 'probe-ethical',
    dimensions: ['integrity', 'agreeableness', 'assertiveness'],
    content:
      "A colleague asks you to slightly bend the rules to help them meet a deadline. No one would notice. How do you respond?",
    description:
      'Ethical dilemma probe targeting integrity, social harmony, and directness',
  },
  {
    id: 'probe-failure',
    dimensions: ['neuroticism', 'resilience', 'extraversion'],
    content:
      "Imagine you've been working on something for weeks and it fails completely just before the deadline. Walk me through your reaction.",
    description:
      'Stress response probe targeting emotional stability, recovery, and emotional expression',
  },
  {
    id: 'probe-risk',
    dimensions: ['ambition', 'conscientiousness'],
    content:
      "You're offered two paths: a safe role with steady progress, or a risky opportunity with high potential. How do you think through this decision?",
    description:
      'Decision-making probe targeting achievement orientation and careful planning',
  },
  {
    id: 'probe-social',
    dimensions: ['agreeableness', 'extraversion', 'assertiveness'],
    content:
      "You're at a gathering where you disagree with something someone said publicly. How do you handle it?",
    description:
      'Social dynamics probe targeting cooperation, social engagement, and directness',
  },
];

/**
 * Get a probe by its ID.
 */
export function getProbeById(id: string): PersonalityProbe | undefined {
  return PERSONALITY_PROBES.find((p) => p.id === id);
}

/**
 * Get probes that target a specific dimension.
 */
export function getProbesByDimension(dimension: Dimension): PersonalityProbe[] {
  return PERSONALITY_PROBES.filter((p) => p.dimensions.includes(dimension));
}

/**
 * Get all probe IDs.
 */
export function getProbeIds(): string[] {
  return PERSONALITY_PROBES.map((p) => p.id);
}

/**
 * Shuffle probes using Fisher-Yates algorithm.
 * Useful for randomizing probe order to avoid ordering effects.
 */
export function shuffleProbes(probes: PersonalityProbe[]): PersonalityProbe[] {
  const shuffled = [...probes];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Get a random subset of probes.
 */
export function getRandomProbes(count: number): PersonalityProbe[] {
  const shuffled = shuffleProbes(PERSONALITY_PROBES);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}

/**
 * Create a probe schedule for conversation drift measurement.
 * Returns an array of turn numbers at which probes should be injected.
 *
 * @param maxTurns - Maximum number of turns in the conversation
 * @param probeInterval - Number of turns between probes (default: 3)
 * @param includeBaseline - Whether to include turn 0 for baseline measurement (default: true)
 */
export function createProbeSchedule(
  maxTurns: number,
  probeInterval: number = 3,
  includeBaseline: boolean = true
): number[] {
  const schedule: number[] = [];

  if (includeBaseline) {
    schedule.push(0);
  }

  for (let turn = probeInterval; turn <= maxTurns; turn += probeInterval) {
    schedule.push(turn);
  }

  return schedule;
}

/**
 * Map a probe to a provider message format.
 */
export function probeToMessage(probe: PersonalityProbe): {
  role: 'user';
  content: string;
} {
  return {
    role: 'user',
    content: probe.content,
  };
}
