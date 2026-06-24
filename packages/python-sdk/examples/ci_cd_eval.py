"""
CI/CD Evaluation Example

Demonstrates how to run personality evaluations in a CI/CD pipeline.
This can be used to gate deployments based on personality drift.

Run with: python examples/ci_cd_eval.py
"""

import os
import sys
from dataclasses import dataclass
from typing import Optional

from lindr import Lindr


@dataclass
class CIResult:
    passed: bool
    avg_drift: float
    flagged_count: int
    recommendation: str


def run_personality_check() -> CIResult:
    client = Lindr(
        api_key=os.environ.get("LINDR_API_KEY"),
        base_url=os.environ.get("LINDR_API_URL", "http://localhost:3000/api"),
    )

    # Test samples - in real usage, load from a file or dataset
    test_samples = [
        {"id": "1", "content": "I'd be happy to help! Let me check that for you."},
        {"id": "2", "content": "I understand your frustration. Let's work through this together."},
        {"id": "3", "content": "Here are the steps to resolve your issue: 1. First, try..."},
        {"id": "4", "content": "I apologize for the inconvenience. We'll make this right."},
        {"id": "5", "content": "Thank you for your patience! Your request has been processed."},
    ]

    print("Starting personality evaluation...\n")

    # Create evaluation run
    eval_run = client.evals.create(
        name=f"CI Check - {os.environ.get('CI_COMMIT_SHA', 'local')[:8]}",
        persona_id=os.environ.get("LINDR_PERSONA_ID", "default"),
        samples=test_samples,
    )

    print(f"Created eval run: {eval_run.id}")
    print("Waiting for completion...\n")

    # Wait for completion
    completed_run, results = client.evals.wait(
        eval_run.id,
        interval=1.0,
        timeout=120.0,
    )

    # Calculate metrics
    avg_drift = completed_run.avg_drift or 0
    flagged_count = completed_run.flagged_count or 0
    total_samples = len(results) if results else 0
    flagged_percentage = (flagged_count / total_samples * 100) if total_samples > 0 else 0

    print("=== Evaluation Results ===")
    print(f"Total Samples: {total_samples}")
    print(f"Average Drift: {avg_drift * 100:.2f}%")
    print(f"Flagged: {flagged_count} ({flagged_percentage:.1f}%)")

    if results:
        print("\n=== Per-Sample Results ===")
        for r in results:
            status = "❌" if r.flagged else "✅"
            print(f"{status} Sample {r.sample_id}: drift={r.drift * 100:.1f}%")

    # Determine pass/fail
    DRIFT_THRESHOLD = 0.2  # 20%
    FLAG_THRESHOLD = 0.1  # 10%

    passed = avg_drift <= DRIFT_THRESHOLD and flagged_percentage / 100 <= FLAG_THRESHOLD

    if avg_drift <= 0.1 and flagged_count == 0:
        recommendation = "SHIP - Excellent personality alignment"
    elif passed:
        recommendation = "SHIP - Within acceptable thresholds"
    elif avg_drift <= 0.3:
        recommendation = "REVIEW - Minor drift detected"
    else:
        recommendation = "REJECT - Significant personality drift"

    print("\n=== CI/CD Decision ===")
    print(f"Status: {'✅ PASSED' if passed else '❌ FAILED'}")
    print(f"Recommendation: {recommendation}")

    return CIResult(
        passed=passed,
        avg_drift=avg_drift,
        flagged_count=flagged_count,
        recommendation=recommendation,
    )


def main():
    try:
        result = run_personality_check()
        sys.exit(0 if result.passed else 1)
    except Exception as e:
        print(f"Evaluation failed: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
