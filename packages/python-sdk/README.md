# lindr

Official Python SDK for [Lindr](https://github.com/lindr-ai/lindr) - LLM personality monitoring and evaluation.

## Installation

```bash
pip install lindr
```

## Quick Start

```python
from lindr import Lindr

client = Lindr(
    api_key="your-api-key",
    base_url="http://localhost:3000/api",  # or your self-hosted instance
)

# Analyze text for personality
result = client.analyze("Hello! How can I help you today?")
print(result.scores.openness)      # 0.72
print(result.scores.agreeableness) # 0.85
```

## Features

### Personality Analysis

```python
# Quick analysis
result = client.analyze("Your text here")
print(result.scores.openness)  # 0.72

# With persona comparison
result = client.analyze("Your text here", persona_id="helpful-assistant")
print(result.drift)  # How far from target persona
```

### Async Support

All methods have async versions prefixed with `a`:

```python
import asyncio
from lindr import Lindr

async def main():
    client = Lindr(api_key="your-api-key")
    result = await client.aanalyze("Hello!")
    print(result.scores)

asyncio.run(main())
```

### Persona Management

```python
# List personas
personas = client.personas.list()

# Create a persona
persona = client.personas.create(
    name="Helpful Assistant",
    target_scores={
        "openness": 0.8,
        "conscientiousness": 0.9,
        "extraversion": 0.7,
        "agreeableness": 0.9,
        "neuroticism": 0.2,
        "assertiveness": 0.6,
        "ambition": 0.7,
        "resilience": 0.8,
        "integrity": 0.95,
        "curiosity": 0.8,
    },
    tolerances={
        "agreeableness": 0.1,
        "integrity": 0.05,
    },
)

# Test against a persona
analysis = client.personas.sandbox(persona.id, "Hello!")
```

### Real-time Monitoring

```python
# Create a monitor
monitor = client.monitors.create(
    name="Production Support Bot",
    persona_id="helpful-assistant",
    alerts_enabled=True,
    alert_channels=["email", "slack"],
)

# List monitors
monitors = client.monitors.list()

# Get sessions for a monitor
sessions = client.monitors.sessions(monitor.id)

# Get alerts
alerts = client.monitors.alerts(monitor.id)
```

### Batch Evaluation

```python
# Create a dataset
dataset = client.datasets.create(
    name="Customer Support Prompts",
    prompts=[
        {"id": "1", "messages": [{"role": "user", "content": "How do I reset my password?"}]},
        {"id": "2", "messages": [{"role": "user", "content": "I want a refund"}]},
    ],
)

# Run an evaluation
eval_run = client.evals.create(
    name="GPT-4 Helpfulness Test",
    persona_id="helpful-assistant",
    dataset_id=dataset.id,
)

# Wait for completion
eval_run, results = client.evals.wait(eval_run.id)
print(eval_run.avg_drift)

# Compare two evaluations
comparison = client.evals.compare(
    baseline_eval_id="eval-1",
    candidate_eval_id="eval-2",
)
print(comparison.recommendation)  # "ship", "review", or "reject"
```

### Alert Management

```python
# List unacknowledged alerts
alerts = client.alerts.list(acknowledged=False)

# Acknowledge an alert
client.alerts.acknowledge("alert-id")

# Acknowledge all alerts
client.alerts.acknowledge_all()
```

## Configuration

```python
client = Lindr(
    # Required for authentication
    api_key="sk-...",

    # Self-hosted instance URL (default: https://api.lindr.dev)
    base_url="http://localhost:3000/api",

    # Request timeout in seconds (default: 30.0)
    timeout=60.0,
)
```

## Error Handling

```python
from lindr import (
    Lindr,
    LindrError,
    AuthenticationError,
    RateLimitError,
    ValidationError,
)

try:
    result = client.analyze("text")
except AuthenticationError:
    print("Invalid API key")
except RateLimitError as e:
    print(f"Rate limited, retry after: {e.retry_after}")
except ValidationError as e:
    print(f"Validation error: {e.message}")
except LindrError as e:
    print(f"API error: {e.code} - {e.message}")
```

## Context Manager

```python
# Sync
with Lindr(api_key="...") as client:
    result = client.analyze("Hello!")

# Async
async with Lindr(api_key="...") as client:
    result = await client.aanalyze("Hello!")
```

## Requirements

- Python 3.8+
- httpx
- pydantic

## License

Apache-2.0
