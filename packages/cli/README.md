# @lindr/cli

Command-line interface for [Lindr](https://github.com/lindr-ai/lindr) - LLM personality monitoring.

## Installation

```bash
npm install -g @lindr/cli
```

## Quick Start

```bash
# Configure your API key
lindr config set api-key sk-your-api-key

# Analyze text
lindr analyze "Hello! How can I help you today?"

# Run an evaluation
lindr eval run --persona helpful-assistant --dataset ./prompts.json

# Check monitors
lindr monitor list
```

## Commands

### analyze

Analyze text for personality traits.

```bash
# Basic analysis
lindr analyze "Your text here"

# Compare against a persona
lindr analyze "Your text" --persona <persona-id>

# Output as JSON
lindr analyze "Your text" --json
```

### eval

Run personality evaluations.

```bash
# Run evaluation with a dataset file
lindr eval run --persona <persona-id> --dataset ./prompts.json

# Run with custom threshold
lindr eval run --persona <persona-id> --threshold 0.15

# Check evaluation status
lindr eval status <eval-id>

# List evaluations
lindr eval list
```

Dataset file format (JSON):
```json
[
  { "id": "1", "content": "Hello! How can I help?" },
  { "id": "2", "content": "I understand your concern." }
]
```

### monitor

Manage personality monitors.

```bash
# List all monitors
lindr monitor list

# Get monitor details
lindr monitor get <monitor-id>

# View sessions for a monitor
lindr monitor sessions <monitor-id>

# Pause/resume a monitor
lindr monitor pause <monitor-id>
lindr monitor resume <monitor-id>
```

### alerts

Manage drift alerts.

```bash
# List alerts
lindr alerts list

# List unacknowledged alerts only
lindr alerts list --unacknowledged

# Acknowledge an alert
lindr alerts ack <alert-id>

# Acknowledge all alerts
lindr alerts ack-all
```

### config

Manage CLI configuration.

```bash
# Set configuration
lindr config set api-key <key>
lindr config set base-url https://api.lindr.dev
lindr config set default-persona <persona-id>

# Get configuration
lindr config get api-key

# Clear configuration
lindr config clear api-key

# Show all configuration
lindr config list

# Show config file path
lindr config path
```

## Environment Variables

The CLI also respects these environment variables:

- `LINDR_API_KEY` - API key for authentication
- `LINDR_API_URL` - Base URL of the Lindr API
- `LINDR_PERSONA_ID` - Default persona ID

Environment variables are used as fallbacks if not configured via `lindr config`.

## CI/CD Usage

The CLI is designed for CI/CD integration:

```yaml
# GitHub Actions example
- name: Run personality evaluation
  run: |
    npm install -g @lindr/cli
    lindr eval run --persona ${{ vars.LINDR_PERSONA_ID }} --dataset ./test-prompts.json --threshold 0.2
  env:
    LINDR_API_KEY: ${{ secrets.LINDR_API_KEY }}
```

The `eval run` command will exit with code 1 if the evaluation fails (drift exceeds threshold).

## Output Formats

All commands support JSON output with the `--json` flag:

```bash
lindr analyze "Hello!" --json | jq '.scores.openness'
```

## License

Apache-2.0
