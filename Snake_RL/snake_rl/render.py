from __future__ import annotations

import os
import time
from typing import Any

from snake_rl.agent import QLearningAgent
from snake_rl.env import SnakeEnv

def format_board(obs: dict[str, Any], episode: int | None = None, note: str = "") -> str:
    """Render an ASCII grid snapshot of the current Snake observation."""
    width: int = obs["width"]
    height: int = obs["height"]
    snake: list[tuple[int, int]] = obs["snake"]
    food: tuple[int, int] = obs["food"]
    score: int = obs["score"]
    steps: int = obs["steps"]

    body_set = set(snake[1:])
    head = snake[0] if snake else (-1, -1)

    lines: list[str] = []
    header = f"Score: {score} | Steps: {steps}"
    if episode is not None:
        header = f"Episode: {episode} | " + header
    if note:
        header += f" | {note}"
    lines.append(header)
    lines.append("+" + "--" * width + "+")

    for r in range(height):
        row_cells: list[str] = []
        for c in range(width):
            pos = (r, c)
            if pos == head:
                row_cells.append("H ")
            elif pos in body_set:
                row_cells.append("o ")
            elif pos == food:
                row_cells.append("* ")
            else:
                row_cells.append(". ")
        lines.append("|" + "".join(row_cells) + "|")

    lines.append("+" + "--" * width + "+")
    return "\n".join(lines)


def watch_episodes(
    env: SnakeEnv,
    agent: QLearningAgent,
    episodes: int = 3,
    delay: float = 0.12,
    clear_screen: bool = True,
) -> None:
    """Step through episodes greedily (explore=False) and display each frame."""
    for ep in range(1, episodes + 1):
        obs = env.reset()
        state = agent.get_state_key(obs)
        done = False
        info: dict[str, Any] = {}

        while not done:
            if clear_screen:
                os.system("cls" if os.name == "nt" else "clear")
            print(format_board(obs, episode=ep, note=f"eps={agent.epsilon:.3f}"))
            action = agent.select_action(state, explore=False)
            obs, _, done, info = env.step(action)
            state = agent.get_state_key(obs)
            if delay > 0:
                time.sleep(delay)

        if clear_screen:
            os.system("cls" if os.name == "nt" else "clear")
        reason = info.get("reason", "finished")
        print(format_board(obs, episode=ep, note=f"END ({reason})"))
        if delay > 0:
            time.sleep(max(delay, 0.25))