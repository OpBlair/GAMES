from __future__ import annotations

import random
from enum import IntEnum
from typing import Any


class Action(IntEnum):
    STRAIGHT = 0
    RIGHT = 1
    LEFT = 2


# Clockwise deltas: UP, RIGHT, DOWN, LEFT
_DIRECTIONS: tuple[tuple[int, int], ...] = (
    (-1, 0),
    (0, 1),
    (1, 0),
    (0, -1),
)


class SnakeEnv:
    """Deterministic grid Snake environment with relative turning actions."""

    def __init__(
        self,
        width: int = 10,
        height: int = 10,
        seed: int | None = None,
        max_steps_per_food: int = 100,
    ) -> None:
        if width < 3 or height < 3:
            raise ValueError("Grid width and height must be at least 3.")
        if max_steps_per_food < 1:
            raise ValueError("max_steps_per_food must be at least 1.")

        self.width = width
        self.height = height
        self.max_steps_per_food = max_steps_per_food
        self._rng = random.Random(seed)

        self.snake: list[tuple[int, int]] = []
        self.direction: tuple[int, int] = (0, 1)
        self.food: tuple[int, int] = (0, 0)
        self.score: int = 0
        self.steps: int = 0
        self.steps_since_food: int = 0
        self.done: bool = False

        self.reset(seed=seed)

    def reset(self, seed: int | None = None) -> dict[str, Any]:
        """Reset board state, snake position, score, and food."""
        if seed is not None:
            self._rng = random.Random(seed)

        center_r = self.height // 2
        center_c = max(1, self.width // 2)
        self.direction = (0, 1)
        self.snake = [
            (center_r, center_c),
            (center_r, center_c - 1),
        ]
        self.score = 0
        self.steps = 0
        self.steps_since_food = 0
        self.done = False
        self.food = self._spawn_food()
        return self._get_observation()

    def _turn_direction(self, action: Action | int) -> tuple[int, int]:
        act = Action(action)
        idx = _DIRECTIONS.index(self.direction)
        if act == Action.STRAIGHT:
            return self.direction
        if act == Action.RIGHT:
            return _DIRECTIONS[(idx + 1) % 4]
        return _DIRECTIONS[(idx - 1) % 4]

    def is_collision(self, pos: tuple[int, int], will_grow: bool = False) -> bool:
        """Return True if pos hits a wall or an occupied snake segment."""
        r, c = pos
        if r < 0 or r >= self.height or c < 0 or c >= self.width:
            return True
        # Tail moves out of the way on a normal step unless the snake grows
        body_to_check = self.snake if will_grow else self.snake[:-1]
        return pos in body_to_check

    def _spawn_food(self) -> tuple[int, int]:
        occupied = set(self.snake)
        open_cells = [
            (r, c)
            for r in range(self.height)
            for c in range(self.width)
            if (r, c) not in occupied
        ]
        if not open_cells:
            return (-1, -1)
        return self._rng.choice(open_cells)

    def step(self, action: Action | int) -> tuple[dict[str, Any], float, bool, dict[str, Any]]:
        """Advance the simulation by one relative action."""
        if self.done:
            raise RuntimeError("Episode is already done; call reset() before step().")

        self.direction = self._turn_direction(action)
        head_r, head_c = self.snake[0]
        dr, dc = self.direction
        next_head = (head_r + dr, head_c + dc)

        ate_food = next_head == self.food
        self.steps += 1
        self.steps_since_food = 0 if ate_food else self.steps_since_food + 1

        if self.is_collision(next_head, will_grow=ate_food):
            self.done = True
            return (
                self._get_observation(),
                -10.0,
                True,
                {
                    "ate_food": False,
                    "reason": "collision",
                    "score": self.score,
                    "steps": self.steps,
                },
            )

        self.snake.insert(0, next_head)
        if ate_food:
            self.score += 1
            self.food = self._spawn_food()
            reward = 10.0
            if self.food == (-1, -1):
                self.done = True
                return (
                    self._get_observation(),
                    reward,
                    True,
                    {
                        "ate_food": True,
                        "reason": "board_full",
                        "score": self.score,
                        "steps": self.steps,
                    },
                )
        else:
            self.snake.pop()
            reward = 0.0

        starvation_limit = self.max_steps_per_food * max(1, len(self.snake))
        if self.steps_since_food >= starvation_limit:
            self.done = True
            return (
                self._get_observation(),
                -5.0,
                True,
                {
                    "ate_food": ate_food,
                    "reason": "starvation",
                    "score": self.score,
                    "steps": self.steps,
                },
            )

        return (
            self._get_observation(),
            reward,
            False,
            {
                "ate_food": ate_food,
                "reason": None,
                "score": self.score,
                "steps": self.steps,
            },
        )

    def _get_observation(self) -> dict[str, Any]:
        return {
            "width": self.width,
            "height": self.height,
            "snake": list(self.snake),
            "direction": self.direction,
            "food": self.food,
            "score": self.score,
            "steps": self.steps,
            "steps_since_food": self.steps_since_food,
        }