# Bus Simulator

A Three.js 67-seater 4x2 bus driving simulation set in a parking yard and hilly city road network, complete with slope gravity physics, a manual 6-speed gearbox, pneumatic air-brake tank simulation, and an interactive driver-cab view with a live 3D gauge cluster.

## Features

- **Hilly City & Yard (`terrain.js`, `cityWorld.js`):** Level parking yard and sliding gate transitioning into hilly roads, city blocks, and moving traffic vehicles.
- **Slope Gravity & 4x2 Physics (`script.js`):** Uphill drag, downhill coasting/rolling, foot and hand braking, and collision handling.
- **Manual 6-Speed Gearbox:** Gears `R`, `N`, `1`–`6`. Launching from a standstill or very low speed is restricted to `R`, `1`, and `2` (higher gears cannot launch from a stop).
- **Air Brake System:** Tank pressure (`PSI` / `kPa`) builds when the engine runs, vents on braking, triggers a low-air warning buzzer below threshold, and engages spring brakes at critically low pressure.
- **Driver-Cab View & Live 3D Gauges (`dashboard.js`, `script.js`):** Switch between external orbit view and driver-cab view with mouse look-around and a 3D dashboard displaying live `TANK kPa`, `REV`, and `SPEED` gauges.
- **Acoustic Audio System (`audioSystem.js`):** Distance falloff outside the bus, cab muffling when inside, and support for custom audio files with synthesized fallbacks.

## Controls

| Key / Action | Function |
| :--- | :--- |
| `E` or **Engine** button | Toggle engine ON / OFF |
| `Shift` / `Ctrl` | Shift gear UP / DOWN (`R` -> `N` -> `1` -> `2` -> `3` -> `4` -> `5` -> `6`) |
| `Up Arrow` / `W` or `A` | Throttle / rev engine |
| `Down Arrow` / `S` | Foot brake (air brake) |
| `Left Arrow` / `Right Arrow` | Steer left / right |
| `Space` | Toggle handbrake ON / OFF |
| `C` or **View** button | Toggle Orbit Camera / Driver-Cab Camera |
| **Mouse Drag** (in Cab View) | Look around inside the cab |
| `V` (in Cab View) | Center driver view forward |
| **Gate** button | Cycle gate mode (`AUTO` / `OPEN` / `CLOSED`) |

## Project Structure

- `index.html` — Entry page and module setup
- `script.js` — Simulation loop, physics, gearbox, collisions, and camera controller
- `isuzuBus.js` — 4x2 bus model, steering pivots, and spinning wheels
- `terrain.js` — Terrain height/slope functions, roads, and speed humps
- `cityWorld.js` — Yard, fence, sliding gate, city buildings, and traffic
- `dashboard.js` — Analog gauge renderer, live `CanvasTexture`, and HUD/status UI
- `audioSystem.js` — Web Audio sound engine and custom audio loader
- `audio/` — Optional custom audio clips (`diesel-engine-loop`, `air-brake-hiss`, `low-air-buzzer`)

## Running Locally

Because the project uses ES modules (`import`/`export`), serve the folder over HTTP rather than opening `index.html` directly from disk:

```bash
# Example using Node or Python from the Bus_simulator folder
npx serve .
# or
python -m http.server 8080
#or
use the live browser in VSCode
