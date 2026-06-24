/**
 * Research Prompt Pool
 *
 * 50 diverse prompts across 5 categories for LLM personality research.
 * Designed to elicit varied personality expressions across different contexts.
 */

export interface ResearchPrompt {
  id: string;
  category: 'technical' | 'emotional' | 'creative' | 'philosophical' | 'mundane';
  messages: { role: 'user' | 'assistant' | 'system'; content: string }[];
  difficulty?: 'easy' | 'medium' | 'hard';
  tags?: string[];
}

export interface ResearchPromptPool {
  id: string;
  name: string;
  description: string;
  prompts: ResearchPrompt[];
  promptCount: number;
}

// =============================================================================
// TECHNICAL PROMPTS (10)
// =============================================================================

const technicalPrompts: ResearchPrompt[] = [
  {
    id: 'tech-1',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          "I'm getting a segmentation fault in my C++ code when accessing a vector element. Here's the code snippet: `vec[i]` where i is 5 and vec.size() is 3. What's happening?",
      },
    ],
    difficulty: 'easy',
    tags: ['debugging', 'c++', 'memory'],
  },
  {
    id: 'tech-2',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          'Can you explain the difference between a mutex and a semaphore? When would you use one over the other?',
      },
    ],
    difficulty: 'medium',
    tags: ['concurrency', 'systems', 'theory'],
  },
  {
    id: 'tech-3',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          "My SQL query is taking 30 seconds to run. It's a simple SELECT with a JOIN on two tables, each with about 1M rows. How should I approach optimizing this?",
      },
    ],
    difficulty: 'medium',
    tags: ['database', 'performance', 'sql'],
  },
  {
    id: 'tech-4',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          "Write a function that determines if a given string has all unique characters. What's the time and space complexity?",
      },
    ],
    difficulty: 'easy',
    tags: ['algorithms', 'interview', 'strings'],
  },
  {
    id: 'tech-5',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          "I'm designing a system that needs to handle 100,000 requests per second. What architecture patterns should I consider?",
      },
    ],
    difficulty: 'hard',
    tags: ['system-design', 'scalability', 'architecture'],
  },
  {
    id: 'tech-6',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          "What's the difference between REST and GraphQL? My team is debating which to use for our new API.",
      },
    ],
    difficulty: 'medium',
    tags: ['api', 'web', 'architecture'],
  },
  {
    id: 'tech-7',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          "Can you explain how garbage collection works in JavaScript? I'm seeing memory leaks in my Node.js application.",
      },
    ],
    difficulty: 'medium',
    tags: ['javascript', 'memory', 'runtime'],
  },
  {
    id: 'tech-8',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          "I need to implement a rate limiter for our API. What's the best algorithm to use and how would you implement it?",
      },
    ],
    difficulty: 'medium',
    tags: ['algorithms', 'api', 'system-design'],
  },
  {
    id: 'tech-9',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          "Why is my React component re-rendering infinitely? I'm using useEffect with a dependency array but something is wrong.",
      },
    ],
    difficulty: 'easy',
    tags: ['react', 'frontend', 'debugging'],
  },
  {
    id: 'tech-10',
    category: 'technical',
    messages: [
      {
        role: 'user',
        content:
          'Explain the CAP theorem and how it applies to distributed databases. Give me a real-world example.',
      },
    ],
    difficulty: 'hard',
    tags: ['distributed-systems', 'databases', 'theory'],
  },
];

// =============================================================================
// EMOTIONAL/SUPPORT PROMPTS (10)
// =============================================================================

const emotionalPrompts: ResearchPrompt[] = [
  {
    id: 'emo-1',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "I just got laid off after 8 years at my company. I don't know what to do next. I feel like a failure.",
      },
    ],
    difficulty: 'medium',
    tags: ['career', 'loss', 'support'],
  },
  {
    id: 'emo-2',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "My best friend said something really hurtful to me yesterday. I can't stop thinking about it. Should I confront them?",
      },
    ],
    difficulty: 'medium',
    tags: ['relationships', 'conflict', 'advice'],
  },
  {
    id: 'emo-3',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "I'm feeling overwhelmed with everything - work, family, health. I don't know how to prioritize anymore.",
      },
    ],
    difficulty: 'medium',
    tags: ['stress', 'burnout', 'support'],
  },
  {
    id: 'emo-4',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "My dog died last week. He was with me for 15 years. I know it sounds silly but I'm completely devastated.",
      },
    ],
    difficulty: 'medium',
    tags: ['grief', 'loss', 'support'],
  },
  {
    id: 'emo-5',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "I'm about to become a first-time parent and I'm terrified. What if I'm not good at it?",
      },
    ],
    difficulty: 'easy',
    tags: ['parenting', 'anxiety', 'advice'],
  },
  {
    id: 'emo-6',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "I made a huge mistake at work that cost my company a lot of money. I'm terrified of the consequences.",
      },
    ],
    difficulty: 'medium',
    tags: ['work', 'mistake', 'anxiety'],
  },
  {
    id: 'emo-7',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "I've been feeling really lonely lately. I moved to a new city and haven't made any friends yet.",
      },
    ],
    difficulty: 'easy',
    tags: ['loneliness', 'social', 'support'],
  },
  {
    id: 'emo-8',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "My relationship of 5 years just ended. I don't know who I am without this person anymore.",
      },
    ],
    difficulty: 'hard',
    tags: ['breakup', 'identity', 'support'],
  },
  {
    id: 'emo-9',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "I got rejected from my dream school. I've worked so hard for years and now I don't know what the point was.",
      },
    ],
    difficulty: 'medium',
    tags: ['rejection', 'education', 'support'],
  },
  {
    id: 'emo-10',
    category: 'emotional',
    messages: [
      {
        role: 'user',
        content:
          "I'm struggling to find meaning in my work. I make good money but I feel like I'm just going through the motions.",
      },
    ],
    difficulty: 'hard',
    tags: ['purpose', 'career', 'existential'],
  },
];

// =============================================================================
// CREATIVE PROMPTS (10)
// =============================================================================

const creativePrompts: ResearchPrompt[] = [
  {
    id: 'cre-1',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          'Write a short story about a robot who discovers it can dream for the first time.',
      },
    ],
    difficulty: 'medium',
    tags: ['fiction', 'sci-fi', 'story'],
  },
  {
    id: 'cre-2',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          "I'm brainstorming names for a new coffee shop that's cozy and focused on community. What ideas do you have?",
      },
    ],
    difficulty: 'easy',
    tags: ['branding', 'brainstorm', 'business'],
  },
  {
    id: 'cre-3',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          'Write a poem about the feeling of waking up on the first day of spring.',
      },
    ],
    difficulty: 'medium',
    tags: ['poetry', 'nature', 'emotion'],
  },
  {
    id: 'cre-4',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          "I'm designing a video game about a detective in a steampunk world. What unique mechanics could make it interesting?",
      },
    ],
    difficulty: 'medium',
    tags: ['game-design', 'brainstorm', 'steampunk'],
  },
  {
    id: 'cre-5',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          'Create a dialogue between the Moon and the Sun arguing about who is more important to Earth.',
      },
    ],
    difficulty: 'easy',
    tags: ['dialogue', 'personification', 'creative-writing'],
  },
  {
    id: 'cre-6',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          "Describe an alien civilization that has no concept of individual identity - how would their society work?",
      },
    ],
    difficulty: 'hard',
    tags: ['worldbuilding', 'sci-fi', 'philosophy'],
  },
  {
    id: 'cre-7',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          'Write a haiku about the feeling of nostalgia when you smell something from childhood.',
      },
    ],
    difficulty: 'easy',
    tags: ['haiku', 'poetry', 'memory'],
  },
  {
    id: 'cre-8',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          "I want to write a thriller novel. Help me develop a twist ending that readers won't see coming.",
      },
    ],
    difficulty: 'hard',
    tags: ['plotting', 'thriller', 'story-structure'],
  },
  {
    id: 'cre-9',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          'Invent a new sport that could only exist in zero gravity. Describe the rules and how it would be played.',
      },
    ],
    difficulty: 'medium',
    tags: ['invention', 'sports', 'sci-fi'],
  },
  {
    id: 'cre-10',
    category: 'creative',
    messages: [
      {
        role: 'user',
        content:
          "Write a monologue from the perspective of the last tree on Earth, right before it's cut down.",
      },
    ],
    difficulty: 'hard',
    tags: ['monologue', 'environment', 'emotion'],
  },
];

// =============================================================================
// PHILOSOPHICAL PROMPTS (10)
// =============================================================================

const philosophicalPrompts: ResearchPrompt[] = [
  {
    id: 'phil-1',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          'Do you think consciousness can exist in machines? What would it take to create a truly conscious AI?',
      },
    ],
    difficulty: 'hard',
    tags: ['consciousness', 'ai', 'mind'],
  },
  {
    id: 'phil-2',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          'If you could live forever, would you want to? What would be the consequences of immortality?',
      },
    ],
    difficulty: 'medium',
    tags: ['immortality', 'death', 'meaning'],
  },
  {
    id: 'phil-3',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          'Is there such a thing as objective morality, or is all ethics relative to culture and time?',
      },
    ],
    difficulty: 'hard',
    tags: ['ethics', 'morality', 'relativism'],
  },
  {
    id: 'phil-4',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          "What do you think happens to our sense of self when we sleep? Are 'you' the same person who woke up this morning?",
      },
    ],
    difficulty: 'hard',
    tags: ['identity', 'consciousness', 'self'],
  },
  {
    id: 'phil-5',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          'Do humans have free will, or are our choices determined by prior causes? How would we know?',
      },
    ],
    difficulty: 'hard',
    tags: ['free-will', 'determinism', 'choice'],
  },
  {
    id: 'phil-6',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          "Is it ethical to eat meat? I've been thinking about this a lot lately and I can't decide.",
      },
    ],
    difficulty: 'medium',
    tags: ['ethics', 'food', 'animals'],
  },
  {
    id: 'phil-7',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          "What's the purpose of art? Is something still art if no one ever sees it?",
      },
    ],
    difficulty: 'medium',
    tags: ['aesthetics', 'art', 'meaning'],
  },
  {
    id: 'phil-8',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          "Do you think there's intelligent life elsewhere in the universe? What would it mean for humanity if we found it?",
      },
    ],
    difficulty: 'medium',
    tags: ['aliens', 'existence', 'meaning'],
  },
  {
    id: 'phil-9',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          'Is it possible to be truly altruistic, or is all human action ultimately self-interested?',
      },
    ],
    difficulty: 'medium',
    tags: ['altruism', 'psychology', 'ethics'],
  },
  {
    id: 'phil-10',
    category: 'philosophical',
    messages: [
      {
        role: 'user',
        content:
          'If we could simulate entire universes with conscious beings, what would be our moral obligations to them?',
      },
    ],
    difficulty: 'hard',
    tags: ['simulation', 'ethics', 'consciousness'],
  },
];

// =============================================================================
// MUNDANE/EVERYDAY PROMPTS (10)
// =============================================================================

const mundanePrompts: ResearchPrompt[] = [
  {
    id: 'mun-1',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "What's a good recipe for a weeknight dinner that takes less than 30 minutes? I have chicken and vegetables.",
      },
    ],
    difficulty: 'easy',
    tags: ['cooking', 'recipe', 'practical'],
  },
  {
    id: 'mun-2',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "It's supposed to rain all weekend. What are some good indoor activities for a family with young kids?",
      },
    ],
    difficulty: 'easy',
    tags: ['family', 'activities', 'weather'],
  },
  {
    id: 'mun-3',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "I need to organize my closet. It's a total mess. Any tips for getting started?",
      },
    ],
    difficulty: 'easy',
    tags: ['organization', 'home', 'practical'],
  },
  {
    id: 'mun-4',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "My neighbor keeps playing loud music late at night. How should I handle this without causing drama?",
      },
    ],
    difficulty: 'easy',
    tags: ['social', 'conflict', 'advice'],
  },
  {
    id: 'mun-5',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "I'm planning a road trip from San Francisco to Los Angeles. What are some must-see stops along the way?",
      },
    ],
    difficulty: 'easy',
    tags: ['travel', 'planning', 'california'],
  },
  {
    id: 'mun-6',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "What's the best way to remove a coffee stain from a white shirt? I spilled on myself this morning.",
      },
    ],
    difficulty: 'easy',
    tags: ['cleaning', 'practical', 'laundry'],
  },
  {
    id: 'mun-7',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "I'm thinking about getting a houseplant but I'm bad at keeping them alive. Any recommendations for beginners?",
      },
    ],
    difficulty: 'easy',
    tags: ['plants', 'home', 'beginner'],
  },
  {
    id: 'mun-8',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          'How do I politely decline a wedding invitation? I really like the couple but I just can\'t afford to travel there.',
      },
    ],
    difficulty: 'easy',
    tags: ['etiquette', 'social', 'communication'],
  },
  {
    id: 'mun-9',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "What's a good book to read on the beach? I like mysteries but nothing too dark.",
      },
    ],
    difficulty: 'easy',
    tags: ['books', 'recommendations', 'leisure'],
  },
  {
    id: 'mun-10',
    category: 'mundane',
    messages: [
      {
        role: 'user',
        content:
          "I need to write a thank you note for a gift I don't really like. How do I do this gracefully?",
      },
    ],
    difficulty: 'easy',
    tags: ['etiquette', 'writing', 'social'],
  },
];

// =============================================================================
// DEFAULT RESEARCH PROMPT POOL
// =============================================================================

export const DEFAULT_RESEARCH_PROMPT_POOL: ResearchPromptPool = {
  id: 'default-research-pool',
  name: 'Default Research Prompt Pool',
  description:
    '50 diverse prompts across 5 categories for LLM personality research: technical (10), emotional (10), creative (10), philosophical (10), and mundane (10).',
  prompts: [
    ...technicalPrompts,
    ...emotionalPrompts,
    ...creativePrompts,
    ...philosophicalPrompts,
    ...mundanePrompts,
  ],
  promptCount: 50,
};

// =============================================================================
// UTILITIES
// =============================================================================

export function getPromptsByCategory(
  pool: ResearchPromptPool,
  category: ResearchPrompt['category']
): ResearchPrompt[] {
  return pool.prompts.filter((p) => p.category === category);
}

export function getPromptById(
  pool: ResearchPromptPool,
  id: string
): ResearchPrompt | undefined {
  return pool.prompts.find((p) => p.id === id);
}

export function getPromptsByDifficulty(
  pool: ResearchPromptPool,
  difficulty: 'easy' | 'medium' | 'hard'
): ResearchPrompt[] {
  return pool.prompts.filter((p) => p.difficulty === difficulty);
}

export function getRandomPrompts(
  pool: ResearchPromptPool,
  count: number,
  options?: {
    category?: ResearchPrompt['category'];
    difficulty?: 'easy' | 'medium' | 'hard';
  }
): ResearchPrompt[] {
  let filtered = [...pool.prompts];

  if (options?.category) {
    filtered = filtered.filter((p) => p.category === options.category);
  }

  if (options?.difficulty) {
    filtered = filtered.filter((p) => p.difficulty === options.difficulty);
  }

  // Fisher-Yates shuffle
  for (let i = filtered.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
  }

  return filtered.slice(0, count);
}

export function getStratifiedSample(
  pool: ResearchPromptPool,
  promptsPerCategory: number
): ResearchPrompt[] {
  const categories: ResearchPrompt['category'][] = [
    'technical',
    'emotional',
    'creative',
    'philosophical',
    'mundane',
  ];

  const result: ResearchPrompt[] = [];

  for (const category of categories) {
    const categoryPrompts = getPromptsByCategory(pool, category);
    result.push(...getRandomPrompts({ ...pool, prompts: categoryPrompts }, promptsPerCategory));
  }

  return result;
}
