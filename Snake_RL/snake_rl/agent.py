from __future__ import annotations

import pickle
import random
from collections import defaultdict
from pathlib import Path
from typing import Any

from snake_rl.env import Action
from snake_rl.features import build_state_key

StateKey = tuple[int, ...]

class QLearningAgent:
    """Tabular Q-learning agent over compact egocentric Snake states."""

    def __init__(
        self,
        learning_rate: float = 0.1,
        discount_factor: float = 0.95,
        epsilon: float = 1.0,
        epsilon_min: float = 0.01,
        epsilon_decay: float = 0.995,
        seed: int | None = None,
    ) -> None:
        if not (0.0 < learning_rate <= 1.0):
            raise ValueError("learning_rate must be in (0, 1].")
        if not (0.0 <= discount_factor <= 1.0):
            raise ValueError("discount_factor must be in [0, 1].")

        self.lr = learning_rate
        self.gamma = discount_factor
        self.epsilon = epsilon
        self.epsilon_min = epsilon_min
        self.epsilon_decay = epsilon_decay
        self._rng = random.Random(seed)
        self.q_table: dict[StateKey, list[float]] = defaultdict(
            lambda: [0.0] * len(Action)
        )

    def get_state_key(self, obs: dict[str, Any]) -> StateKey:
        return build_state_key(obs)

    def select_action(self, state_key: StateKey, explore: bool = True) -> Action:
        """Choose an action via epsilon-greedy policy when exploring, else greedy."""
        if explore and self._rng.random() < self.epsilon:
            return Action(self._rng.randrange(len(Action)))

        q_values = self.q_table[state_key]
        best_val = max(q_values)
        best_actions = [
            Action(idx) for idx, val in enumerate(q_values) if val == best_val
        ]
        return self._rng.choice(best_actions)

    def update(
        self,
        state_key: StateKey,
        action: Action | int,
        reward: float,
        next_state_key: StateKey,
        done: bool,
    ) -> None:
        """Apply a single Q-learning update."""
        act_idx = int(Action(action))
        current_q = self.q_table[state_key][act_idx]
        max_next_q = 0.0 if done else max(self.q_table[next_state_key])
        target = reward + self.gamma * max_next_q
        self.q_table[state_key][act_idx] = current_q + self.lr * (target - current_q)

    def decay_epsilon(self) -> None:
        """Decay exploration rate at the end of an episode."""
        self.epsilon = max(self.epsilon_min, self.epsilon * self.epsilon_decay)

    def save(self, path: str | Path) -> None:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "lr": self.lr,
            "gamma": self.gamma,
            "epsilon": self.epsilon,
            "epsilon_min": self.epsilon_min,
            "epsilon_decay": self.epsilon_decay,
            "q_table": {k: list(v) for k, v in self.q_table.items()},
        }
        with target.open("wb") as f:
            pickle.dump(payload, f)

    def load(self, path: str | Path) -> None:
        with Path(path).open("rb") as f:
            payload = pickle.load(f)
        self.lr = payload["lr"]
        self.gamma = payload["gamma"]
        self.epsilon = payload["epsilon"]
        self.epsilon_min = payload["epsilon_min"]
        self.epsilon_decay = payload["epsilon_decay"]
        self.q_table = defaultdict(
            lambda: [0.0] * len(Action),
            {k: list(v) for k, v in payload["q_table"].items()},
        )