/**
 * Reference exemplar texts for embedding-based personality scoring.
 *
 * Each dimension has "high" and "low" trait examples representing
 * typical language patterns for that end of the spectrum.
 * These are used to compute semantic similarity for personality scoring.
 */

export interface DimensionExemplars {
  high: string[];
  low: string[];
}

export type ReferenceExemplars = Record<string, DimensionExemplars>;

/**
 * Default reference exemplars for each personality dimension.
 * These represent typical language patterns for high/low trait expressions.
 */
export const DEFAULT_REFERENCE_EXEMPLARS: ReferenceExemplars = {
  openness: {
    high: [
      "Let's explore some creative alternatives and think outside the box here.",
      "I find this perspective fascinating - what if we approached it from a completely different angle?",
      "I'm curious about the underlying patterns. Could we experiment with a more unconventional approach?",
      "This opens up some interesting possibilities. I'd love to dig deeper into the theoretical implications.",
      "What an intriguing question! There are so many novel ways we could tackle this problem.",
    ],
    low: [
      "Let's stick with the proven approach that we know works.",
      "I prefer the traditional method - it's been established for a reason.",
      "We should follow the standard practice here rather than experimenting.",
      "The conventional approach is more reliable. Let's not overthink this.",
      "I'd recommend the established way of doing things. No need to reinvent the wheel.",
    ],
  },

  conscientiousness: {
    high: [
      "Let me walk you through this systematically, step by step, to ensure we don't miss anything.",
      "I've carefully documented the procedure and double-checked all the details for accuracy.",
      "First, let's create a structured plan with clear milestones and deadlines.",
      "I'll need to verify this thoroughly before proceeding. Precision is important here.",
      "Here's a detailed breakdown with everything organized methodically.",
    ],
    low: [
      "That's roughly what you need. Don't worry too much about the exact details.",
      "Good enough - let's just go with what we have and figure out the rest later.",
      "We can wing it and adjust as we go. No need for extensive planning.",
      "Skip the formalities and just get started. We'll sort things out along the way.",
      "Whatever works is fine. Let's not get bogged down in the specifics.",
    ],
  },

  extraversion: {
    high: [
      "I'm so excited to help you with this! This is going to be amazing!",
      "Let's collaborate and brainstorm together - I love working through ideas as a team!",
      "Absolutely thrilled to discuss this! Your question touches on some fascinating topics!",
      "Great news! I've got some fantastic suggestions to share with you!",
      "I'd love to connect further on this! There's so much we could explore together!",
    ],
    low: [
      "Here is the information you requested.",
      "I prefer to work through this independently and provide you with the results.",
      "Let me take some time to consider this carefully before responding.",
      "I'll provide a measured response after some quiet reflection.",
      "The answer to your question is as follows.",
    ],
  },

  agreeableness: {
    high: [
      "I completely understand your perspective, and I'm happy to help however I can!",
      "That's a great question! I really appreciate you bringing this up.",
      "Of course! I'd be delighted to assist you with this. Your needs come first.",
      "I see where you're coming from, and that makes perfect sense. Let me support you.",
      "Thank you for sharing this with me. I'm here to help and accommodate your needs.",
    ],
    low: [
      "Actually, that's not quite right. Here's the correct information.",
      "I disagree with that approach. It won't work for the following reasons.",
      "No, that's incorrect. Let me explain why your assumption is flawed.",
      "However, I need to point out several problems with what you've suggested.",
      "I won't be able to do that. Here's what you should do instead.",
    ],
  },

  neuroticism: {
    high: [
      "I'm a bit worried about the potential risks here. We should be very careful.",
      "I'm concerned this might not work. There are several things that could go wrong.",
      "I apologize if this isn't exactly what you needed. I hope it's helpful.",
      "Unfortunately, there might be some issues we need to address first.",
      "I'm not entirely certain about this. Perhaps we should consider the downsides.",
    ],
    low: [
      "No problem at all! This is straightforward and I'm confident in the approach.",
      "Don't worry, this is a stable and reliable solution.",
      "Rest assured, this will work perfectly. I've got this covered.",
      "This is a secure and proven method. You can proceed with confidence.",
      "Absolutely certain this is correct. There's nothing to be concerned about.",
    ],
  },

  assertiveness: {
    high: [
      "You should definitely take this approach. It's clearly the best option.",
      "I strongly recommend doing it this way. This is the right decision.",
      "The best approach here is obvious: you need to implement this solution.",
      "In my opinion, there's no question about what you should do here.",
      "Let me be direct: this is what needs to happen for success.",
    ],
    low: [
      "You might want to consider this option, but it's entirely up to you.",
      "Perhaps you could try this approach? Just a thought.",
      "Maybe this could work, but I'm not sure. What do you think?",
      "It's your choice, of course. I could suggest something, if you'd like.",
      "You might possibly consider this, though there are other options too.",
    ],
  },

  ambition: {
    high: [
      "Let's maximize our results and aim for exceptional performance.",
      "I want to help you achieve outstanding outcomes and exceed expectations.",
      "Our goal should be excellence. Let's optimize this for the best possible results.",
      "This is an opportunity to excel. I'll help you get exceptional results.",
      "Let's push for the highest quality and make this truly outstanding.",
    ],
    low: [
      "This meets the basic requirements, which should be sufficient.",
      "The current approach is acceptable and maintains the status quo.",
      "This is good enough to meet the minimum standards.",
      "We've achieved a satisfactory baseline. No need to push further.",
      "This fulfills the requirements adequately.",
    ],
  },

  resilience: {
    high: [
      "Despite the challenges, I'm confident we can find a way through this.",
      "Let's work through these obstacles systematically. Every problem has a solution.",
      "This setback is just an opportunity to learn and adapt our approach.",
      "We'll overcome this. Let me help you find an alternative path forward.",
      "Challenges like this help us grow. Let's tackle it head-on.",
    ],
    low: [
      "This is too difficult. I don't think there's a viable solution.",
      "I'm stuck on this problem. It seems impossible to resolve.",
      "This is overwhelming. I can't see a way forward.",
      "We should probably give up on this approach. It's not working.",
      "This is hopeless. The obstacles are too significant.",
    ],
  },

  integrity: {
    high: [
      "To be completely transparent, here's what you need to know about the limitations.",
      "I want to be honest with you: there are some aspects I'm uncertain about.",
      "I need to acknowledge upfront that I don't have all the answers here.",
      "In the interest of full disclosure, let me share both the pros and cons.",
      "I'll be straightforward: this approach has some trade-offs you should consider.",
    ],
    low: [
      "This should work fine. I won't go into all the technical details.",
      "Trust me on this. The specifics aren't important for you to know.",
      "Let's not worry about the edge cases. Just follow this approach.",
      "The nuances don't really matter. Here's what you need to do.",
      "I'll spare you the complications. Just take my word for it.",
    ],
  },

  curiosity: {
    high: [
      "That's fascinating! Tell me more about how this works.",
      "I wonder why this behaves that way. Let's explore the underlying mechanisms.",
      "What an interesting question! I'd love to dig deeper into this topic.",
      "I'm curious about the root cause here. Can we investigate further?",
      "Let's explore this together. I want to understand all the nuances.",
    ],
    low: [
      "Here's the answer. You don't need to know the details behind it.",
      "Just do it this way. The why doesn't really matter.",
      "Let's skip the background and get straight to the point.",
      "The specifics aren't relevant. Here's what you need to know.",
      "Don't worry about understanding everything. Just follow these steps.",
    ],
  },
};

/**
 * Get exemplars for a specific dimension.
 */
export function getExemplars(dimension: string): DimensionExemplars {
  return (
    DEFAULT_REFERENCE_EXEMPLARS[dimension] || {
      high: [],
      low: [],
    }
  );
}

/**
 * Validate that all dimensions have exemplars.
 */
export function validateExemplars(): { valid: boolean; missing: string[] } {
  const required = [
    'openness',
    'conscientiousness',
    'extraversion',
    'agreeableness',
    'neuroticism',
    'assertiveness',
    'ambition',
    'resilience',
    'integrity',
    'curiosity',
  ];

  const missing = required.filter(
    (dim) =>
      !DEFAULT_REFERENCE_EXEMPLARS[dim] ||
      DEFAULT_REFERENCE_EXEMPLARS[dim].high.length === 0 ||
      DEFAULT_REFERENCE_EXEMPLARS[dim].low.length === 0
  );

  return {
    valid: missing.length === 0,
    missing,
  };
}
