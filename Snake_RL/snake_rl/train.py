from __future__ import annotations

import argparse
from pathlib import Path

from snake_rl.agent import QLearningAgent
from snake_rl.env import SnakeEnv
from snake_rl.features import shape_reward
from snake_rl.render import watch_episodes


def train(
    env: SnakeEnv,
    agent: QLearningAgent,
    episodes: int = 2000,
    log_every: int = 200,
    step_penalty: float = -0.01,
) -> list[int]:
    """Train tabular Q-learning headless and return per-episode scores."""
    scores: list[int] = []

    for ep in range(1, episodes + 1):
        obs = env.reset()
        state = agent.get_state_key(obs)
        done = False
        ep_reward = 0.0

        while not done:
            action = agent.select_action(state, explore=True)
            next_obs, base_reward, done, _ = env.step(action)
            reward = shape_reward(base_reward, step_penalty=step_penalty)
            next_state = agent.get_state_key(next_obs)

            agent.update(state, action, reward, next_state, done)
            state = next_state
            ep_reward += reward

        agent.decay_epsilon()
        scores.append(env.score)

        if log_every > 0 and ep % log_every == 0:
            window = scores[-log_every:]
            avg_score = sum(window) / len(window)
            best_score = max(window)
            print(
                f"Episode {ep}/{episodes} | "
                f"avg_score={avg_score:.2f} | "
                f"best={best_score} | "
                f"last_reward={ep_reward:.2f} | "
                f"eps={agent.epsilon:.3f}"
            )

    return scores


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and watch Snake_RL agent.")
    parser.add_argument("--episodes", type=int, default=2000)
    parser.add_argument("--width", type=int, default=10)
    parser.add_argument("--height", type=int, default=10)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--log-every", type=int, default=200)
    parser.add_argument("--step-penalty", type=float, default=-0.01)
    parser.add_argument(
        "--checkpoint",
        type=Path,
        default=Path("Snake_RL/checkpoints/q_agent.pkl"),
    )
    parser.add_argument("--watch", type=int, default=3, help="Episodes to watch after training")
    parser.add_argument("--delay", type=float, default=0.12, help="Seconds per frame when watching")
    parser.add_argument("--watch-only", action="store_true", help="Skip training and load checkpoint")
    args = parser.parse_args()

    env = SnakeEnv(width=args.width, height=args.height, seed=args.seed)
    agent = QLearningAgent(seed=args.seed)

    if args.watch_only:
        agent.load(args.checkpoint)
    else:
        train(
            env=env,
            agent=agent,
            episodes=args.episodes,
            log_every=args.log_every,
            step_penalty=args.step_penalty,
        )
        agent.save(args.checkpoint)
        print(f"Saved checkpoint to {args.checkpoint}")

    if args.watch > 0:
        watch_episodes(env=env, agent=agent, episodes=args.watch, delay=args.delay)


if __name__ == "__main__":
    main()