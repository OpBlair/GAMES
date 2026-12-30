from snake_rl.env import Action, SnakeEnv
from snake_rl.features import build_state_key, shape_reward


def test_reset_is_deterministic_with_seed():
    env1 = SnakeEnv(width=8, height=8, seed=42)
    env2 = SnakeEnv(width=8, height=8, seed=42)

    obs1 = env1.reset(seed=42)
    obs2 = env2.reset(seed=42)

    assert obs1["snake"] == obs2["snake"]
    assert obs1["food"] == obs2["food"]
    assert obs1["direction"] == obs2["direction"]
    assert obs1["score"] == 0


def test_step_moves_and_does_not_grow_without_food():
    env = SnakeEnv(width=8, height=8, seed=42)
    env.reset(seed=42)
    head_r, head_c = env.snake[0]
    dr, dc = env.direction
    # Place food away from the next straight cell
    env.food = (0, 0) if (head_r + dr, head_c + dc) != (0, 0) else (7, 7)
    prev_len = len(env.snake)

    obs, reward, done, info = env.step(Action.STRAIGHT)

    assert not done
    assert info["ate_food"] is False
    assert obs["snake"][0] == (head_r + dr, head_c + dc)
    assert len(obs["snake"]) == prev_len
    assert reward == 0.0


def test_eating_food_grows_snake_and_awards_reward():
    env = SnakeEnv(width=8, height=8, seed=42)
    env.reset(seed=42)
    head_r, head_c = env.snake[0]
    dr, dc = env.direction
    env.food = (head_r + dr, head_c + dc)
    prev_len = len(env.snake)

    obs, reward, done, info = env.step(Action.STRAIGHT)

    assert not done
    assert info["ate_food"] is True
    assert obs["score"] == 1
    assert len(obs["snake"]) == prev_len + 1
    assert reward == 10.0


def test_wall_collision_ends_episode():
    env = SnakeEnv(width=5, height=5, seed=42)
    env.reset(seed=42)
    env.snake = [(0, 2), (0, 1)]
    env.direction = (-1, 0)  # facing top wall

    _, reward, done, info = env.step(Action.STRAIGHT)

    assert done is True
    assert info["reason"] == "collision"
    assert reward == -10.0


def test_self_collision_ends_episode():
    env = SnakeEnv(width=6, height=6, seed=42)
    env.reset(seed=42)
    # Snake body loops around so turning right runs into neck/body
    env.snake = [(2, 2), (2, 3), (3, 3), (3, 2)]
    env.direction = (-1, 0)  # UP; turning RIGHT goes EAST (2, 3)

    _, reward, done, info = env.step(Action.RIGHT)

    assert done is True
    assert info["reason"] == "collision"
    assert reward == -10.0


def test_starvation_limit_ends_episode():
    env = SnakeEnv(width=6, height=6, seed=42, max_steps_per_food=2)
    env.reset(seed=42)
    env.food = (0, 0)

    done = False
    info: dict[str, object] = {}
    for _ in range(4):
        _, _, done, info = env.step(Action.RIGHT)
        if done:
            break

    assert done is True
    assert info["reason"] == "starvation"


def test_build_state_key_and_shape_reward():
    env = SnakeEnv(width=6, height=6, seed=42)
    env.reset(seed=42)
    env.snake = [(0, 2), (0, 1)]
    env.direction = (-1, 0)
    env.food = (0, 0)

    key = build_state_key(env._get_observation())
    assert len(key) == 11
    assert key[0] == 1  # danger_straight against top wall
    assert shape_reward(10.0, step_penalty=-0.1) == 9.9