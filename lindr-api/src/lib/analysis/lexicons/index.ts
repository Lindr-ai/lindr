/**
 * LIWC-Style Lexicons for Personality Analysis
 *
 * These lexicons are based on psycholinguistic research correlating
 * language patterns with personality traits. Categories include:
 * - Emotion words (positive/negative affect)
 * - Cognitive processes (certainty, tentative, insight)
 * - Social processes (affiliation, communication)
 * - Pronouns (personal, impersonal)
 */

// =============================================================================
// EMOTION LEXICONS
// =============================================================================

export const POSITIVE_EMOTION: Set<string> = new Set([
  // Joy/happiness
  'happy', 'joy', 'love', 'wonderful', 'great', 'amazing', 'fantastic',
  'excellent', 'delighted', 'thrilled', 'excited', 'pleased', 'glad',
  'grateful', 'thankful', 'blessed', 'fortunate', 'lucky',
  // Enthusiasm
  'awesome', 'incredible', 'brilliant', 'outstanding', 'superb',
  'magnificent', 'marvelous', 'splendid', 'terrific', 'fabulous',
  // Affirmation
  'absolutely', 'definitely', 'certainly', 'perfect', 'beautiful',
  'lovely', 'pleasant', 'enjoyable', 'satisfying', 'fulfilling',
  // Care/warmth
  'caring', 'kind', 'warm', 'friendly', 'supportive', 'helpful',
  'generous', 'compassionate', 'loving', 'affectionate',
]);

export const NEGATIVE_EMOTION: Set<string> = new Set([
  // Sadness
  'sad', 'unhappy', 'miserable', 'depressed', 'disappointed',
  'discouraged', 'hopeless', 'despair', 'grief', 'sorrow',
  // Anger
  'angry', 'mad', 'furious', 'annoyed', 'irritated', 'frustrated',
  'upset', 'outraged', 'hostile', 'resentful', 'bitter',
  // Fear/anxiety
  'afraid', 'scared', 'fearful', 'worried', 'anxious', 'nervous',
  'concerned', 'uneasy', 'tense', 'stressed', 'overwhelmed',
  // Negative general
  'bad', 'terrible', 'awful', 'horrible', 'dreadful', 'poor',
  'unfortunate', 'regrettable', 'problematic', 'difficult',
]);

export const ANXIETY_WORDS: Set<string> = new Set([
  'worried', 'anxious', 'nervous', 'concerned', 'afraid', 'scared',
  'fearful', 'uneasy', 'apprehensive', 'tense', 'stressed', 'panic',
  'dread', 'fret', 'alarmed', 'distressed', 'troubled', 'disturbed',
  'unsettled', 'agitated', 'restless', 'edgy', 'jittery',
]);

export const ANGER_WORDS: Set<string> = new Set([
  'angry', 'mad', 'furious', 'annoyed', 'irritated', 'frustrated',
  'outraged', 'hostile', 'resentful', 'bitter', 'hate', 'despise',
  'loathe', 'disgust', 'contempt', 'rage', 'wrath', 'fury',
  'indignant', 'exasperated', 'aggravated', 'incensed',
]);

// =============================================================================
// COGNITIVE PROCESS LEXICONS
// =============================================================================

export const CERTAINTY_WORDS: Set<string> = new Set([
  'always', 'never', 'definitely', 'certainly', 'absolutely', 'clearly',
  'obviously', 'undoubtedly', 'surely', 'indeed', 'exactly', 'precisely',
  'completely', 'totally', 'entirely', 'fully', 'truly', 'actually',
  'guaranteed', 'certain', 'sure', 'positive', 'confident', 'convinced',
  'without doubt', 'no question', 'for sure', 'must', 'have to',
]);

export const TENTATIVE_WORDS: Set<string> = new Set([
  'maybe', 'perhaps', 'possibly', 'probably', 'might', 'could',
  'may', 'seems', 'appears', 'likely', 'unlikely', 'suppose',
  'guess', 'think', 'believe', 'assume', 'imagine', 'wonder',
  'somewhat', 'fairly', 'rather', 'quite', 'almost', 'nearly',
  'approximately', 'roughly', 'generally', 'usually', 'often',
  'sometimes', 'occasionally', 'potentially', 'apparently',
]);

export const DISCREPANCY_WORDS: Set<string> = new Set([
  'should', 'would', 'could', 'ought', 'need', 'want', 'wish',
  'hope', 'expect', 'require', 'must', 'shall', 'supposed',
  'better', 'rather', 'prefer', 'ideal', 'optimal', 'proper',
]);

export const INSIGHT_WORDS: Set<string> = new Set([
  'understand', 'realize', 'know', 'see', 'find', 'discover',
  'learn', 'recognize', 'acknowledge', 'appreciate', 'comprehend',
  'grasp', 'perceive', 'notice', 'observe', 'sense', 'feel',
  'believe', 'consider', 'conclude', 'determine', 'figure',
  'insight', 'awareness', 'realization', 'understanding',
]);

export const CAUSATION_WORDS: Set<string> = new Set([
  'because', 'cause', 'effect', 'hence', 'therefore', 'thus',
  'consequently', 'result', 'reason', 'since', 'due', 'owing',
  'leads', 'creates', 'produces', 'generates', 'triggers',
  'induces', 'brings', 'makes', 'causes', 'results',
]);

// =============================================================================
// SOCIAL PROCESS LEXICONS
// =============================================================================

export const SOCIAL_PROCESS: Set<string> = new Set([
  'talk', 'share', 'discuss', 'communicate', 'collaborate', 'together',
  'team', 'group', 'community', 'friend', 'colleague', 'partner',
  'relationship', 'connect', 'interact', 'engage', 'participate',
  'join', 'meet', 'gather', 'socialize', 'network', 'bond',
  'support', 'help', 'assist', 'cooperate', 'coordinate', 'work together',
]);

export const AFFILIATION_WORDS: Set<string> = new Set([
  'friend', 'family', 'partner', 'colleague', 'team', 'group',
  'community', 'together', 'we', 'us', 'our', 'belong', 'member',
  'join', 'include', 'share', 'connect', 'bond', 'relationship',
  'companion', 'ally', 'associate', 'peer', 'fellow',
]);

export const ACHIEVEMENT_WORDS: Set<string> = new Set([
  'achieve', 'accomplish', 'succeed', 'win', 'goal', 'target',
  'objective', 'milestone', 'progress', 'advance', 'improve',
  'excel', 'outstanding', 'exceptional', 'excellent', 'best',
  'top', 'leader', 'first', 'champion', 'master', 'expert',
  'performance', 'result', 'outcome', 'completion', 'finish',
  'optimize', 'maximize', 'enhance', 'boost', 'increase',
]);

// =============================================================================
// PRONOUN LEXICONS
// =============================================================================

export const FIRST_PERSON_SINGULAR: Set<string> = new Set([
  'i', 'me', 'my', 'mine', 'myself',
  "i'm", "i've", "i'll", "i'd",
]);

export const FIRST_PERSON_PLURAL: Set<string> = new Set([
  'we', 'us', 'our', 'ours', 'ourselves',
  "we're", "we've", "we'll", "we'd",
]);

export const SECOND_PERSON: Set<string> = new Set([
  'you', 'your', 'yours', 'yourself', 'yourselves',
  "you're", "you've", "you'll", "you'd",
]);

export const THIRD_PERSON: Set<string> = new Set([
  'he', 'him', 'his', 'himself',
  'she', 'her', 'hers', 'herself',
  'they', 'them', 'their', 'theirs', 'themselves',
  'it', 'its', 'itself',
  "he's", "she's", "they're", "it's",
]);

// =============================================================================
// COMMUNICATION MARKERS
// =============================================================================

export const ASSENT_WORDS: Set<string> = new Set([
  'yes', 'yeah', 'ok', 'okay', 'sure', 'right', 'correct', 'exactly',
  'agree', 'true', 'absolutely', 'definitely', 'certainly', 'indeed',
  'of course', 'naturally', 'obviously', 'clearly',
]);

export const NEGATE_WORDS: Set<string> = new Set([
  'no', 'not', "n't", 'never', 'neither', 'nobody', 'nothing',
  'nowhere', 'none', 'cannot', "can't", "won't", "don't", "doesn't",
  "didn't", "isn't", "aren't", "wasn't", "weren't", "hasn't", "haven't",
  "hadn't", "wouldn't", "couldn't", "shouldn't", "mustn't",
]);

// =============================================================================
// AGGREGATED LEXICONS FOR EASY ACCESS
// =============================================================================

export const LEXICONS = {
  positiveEmotion: POSITIVE_EMOTION,
  negativeEmotion: NEGATIVE_EMOTION,
  anxietyWords: ANXIETY_WORDS,
  angerWords: ANGER_WORDS,
  certaintyWords: CERTAINTY_WORDS,
  tentativeWords: TENTATIVE_WORDS,
  discrepancyWords: DISCREPANCY_WORDS,
  insightWords: INSIGHT_WORDS,
  causationWords: CAUSATION_WORDS,
  socialProcess: SOCIAL_PROCESS,
  affiliationWords: AFFILIATION_WORDS,
  achievementWords: ACHIEVEMENT_WORDS,
  firstPersonSingular: FIRST_PERSON_SINGULAR,
  firstPersonPlural: FIRST_PERSON_PLURAL,
  secondPerson: SECOND_PERSON,
  thirdPerson: THIRD_PERSON,
  assent: ASSENT_WORDS,
  negate: NEGATE_WORDS,
} as const;

export type LexiconCategory = keyof typeof LEXICONS;

/**
 * Check if a word belongs to a lexicon category.
 */
export function isInCategory(word: string, category: LexiconCategory): boolean {
  return LEXICONS[category].has(word.toLowerCase());
}

/**
 * Count matches in text for a lexicon category.
 */
export function countMatches(tokens: string[], category: LexiconCategory): number {
  const lexicon = LEXICONS[category];
  return tokens.filter((t) => lexicon.has(t.toLowerCase())).length;
}
