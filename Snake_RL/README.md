# snake_RL

A Snake game and reinforcement learning project in Python, built with a decoupled simulation core, unit tests, and room for headless training plus a visual/browser viewer.

## Project Structure

- `snake_rl/env.py` — Pure Snake simulation (`reset`, `step`, food spawning, growth, collisions, starvation limit).
- `snake_rl/features.py` — Egocentric observation features and reward shaping.
- `snake_rl/agent.py` — Reinforcement learning agent (planned).
- `snake_rl/train.py` — Fast headless training loop and checkpoints (planned).
- `backend/app.py` & `public/` — Optional API and live canvas/play UI (planned).
- `tests/test_snake_env.py` — Unit tests for environment rules and invariants.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -U pip pytest