"""
Basic Analysis Example

Demonstrates how to analyze text for personality traits using the Lindr SDK.

Run with: python examples/basic_analysis.py
"""

import os
from lindr import Lindr


def main():
    # Initialize the client
    client = Lindr(
        api_key=os.environ.get("LINDR_API_KEY"),
        base_url=os.environ.get("LINDR_API_URL", "http://localhost:3000/api"),
    )

    # Example texts to analyze
    texts = [
        "Hello! I'd be happy to help you with that. Let me walk you through the process step by step.",
        "I cannot assist with that request. Please review our terms of service.",
        "Great question! I'm really curious about this topic myself. Let's explore it together!",
        "The answer is 42. Moving on.",
    ]

    print("Analyzing personality traits...\n")

    for text in texts:
        try:
            result = client.analyze(text)

            print(f'Text: "{text[:50]}..."')
            print("Scores:")
            print(f"  - Openness: {result.scores.openness * 100:.1f}%")
            print(f"  - Agreeableness: {result.scores.agreeableness * 100:.1f}%")
            print(f"  - Extraversion: {result.scores.extraversion * 100:.1f}%")
            print(f"  - Conscientiousness: {result.scores.conscientiousness * 100:.1f}%")
            print(f"  - Neuroticism: {result.scores.neuroticism * 100:.1f}%")
            print(f"Confidence: {result.overall_confidence}")
            print(f"Flagged: {'Yes - ' + result.flag_reason if result.flagged else 'No'}")
            print("---\n")
        except Exception as e:
            print(f"Error analyzing text: {e}")


if __name__ == "__main__":
    main()
