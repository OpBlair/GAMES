from __future__ import annotations

from typing import Any

from snake_rl.env import Action, _DIRECTIONS


def _relative_vector(direction: tuple[int, int], action: Action) -> tuple[int, int]:
    idx = _DIRECTIONS.index(direction)
    if action == Action.STRAIGHT:
        return direction
    if action == Action.RIGHT:
        return _DIRECTIONS[(idx + 1) % 4]
    return _DIRECTIONS[(idx - 1) % 4]


def _is_danger(
    pos: tuple[int, int],
    snake: list[tuple[int, int]],
    width: int,
    height: int,
) -> int:
    r, c = pos
    if r < 0 or r >= height or c < 0 or c >= width:
        return 1
    if pos in snake[:-1]:
        return 1
    return 0


def build_state_key(obs: dict[str, Any]) -> tuple[int, ...]:
    """Build a compact 11-bit state tuple for tabular Q-learning."""
    head_r, head_c = obs["snake"][0]
    snake: list[tuple[int, int]] = obs["snake"]
    direction: tuple[int, int] = obs["direction"]
    food_r, food_c = obs["food"]
    width: int = obs["width"]
    height: int = obs["height"]

    straight_dr, straight_dc = _relative_vector(direction, Action.STRAIGHT)
    right_dr, right_dc = _relative_vector(direction, Action.RIGHT)
    left_dr, left_dc = _relative_vector(direction, Action.LEFT)

    danger_straight = _is_danger((head_r + straight_dr, head_c + straight_dc), snake, width, height)
    danger_right = _is_danger((head_r + right_dr, head_c + right_dc), snake, width, height)
    danger_left = _is_danger((head_r + left_dr, head_c + left_dc), snake, width, height)

    dir_up = int(direction == (-1, 0))
    dir_right = int(direction == (0, 1))
    dir_down = int(direction == (1, 0))
    dir_left = int(direction == (0, -1))

    food_left = int(food_c < head_c)
    food_right = int(food_c > head_c)
    food_up = int(food_r < head_r)
    food_down = int(food_r > head_r)

    return (
        danger_straight,
        danger_right,
        danger_left,
        dir_up,
        dir_right,
        dir_down,
        dir_left,
        food_left,
        food_right,
        food_up,
        food_down,
    )


def shape_reward(base_reward: float, step_penalty: float = 0.0) -> float:
    """Apply optional per-step shaping on top of the environment's base reward."""
    return base_reward + step_penalty