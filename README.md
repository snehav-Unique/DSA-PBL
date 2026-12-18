# Block Routes

An original voxel-style pathfinding game. Reach the chest, then see how Breadth-First Search and Dijkstra solve the same map for different objectives.

## Run locally

No dependencies or keys. Use Node.js 20+ for tests, and serve `dist/` over HTTP (ES modules don't run reliably from `file://`).

```sh
npm test
npm run check
python -m http.server 8000 --directory dist
```

Open http://localhost:8000 in your browser. To host it yourself, deploy the contents of `dist/` to any static host. The game stores personal records and custom maps on the current device; there is no server, sign-in requirement in the app itself, analytics, or real-money currency.

## Demo script

1. Open **Muddy Shortcut** at **n = 8**. In Adventure, walk east or take the grassy path north. Coins buy hints; energy tracks what you paid to enter terrain. A hint starts at your current tile.
2. Choose **Learning Lab → BFS**. Step through queue operations. Its least-moves route takes **4 moves, 16 energy**.
3. Switch to **Dijkstra** on the same map. Its least-energy route takes **6 moves, 6 energy**. The Compare view shows both paths and operation counts.
4. Open **Bridge Toll Lab**. This small map adds directed tolls. Dijkstra first queues the chest at **9**, then decreases its key to **3**, moving it ahead of the tile at **5**. Ordinary destination-only costs do not naturally produce decrease-key; the toll makes the operation observable.
5. Open **Custom Map**, pick a brush, and click tiles or use row and column inputs. Test a blocked goal or make a cheap detour. In Custom Map, tapping the board edits it; use the directional buttons, arrows, or WASD to play it.

## Implementation

- `dist/engine.mjs`: implicit graph over a row-major grid, FIFO queue, indexed binary min-heap, settled set, distance and parent arrays, stack-based reconstruction, game and scoring rules.
- `dist/view.mjs`: dependency-free isometric Canvas renderer, picking and visual replay.
- `dist/app.mjs`: Adventure, Lab, Comparison, custom editing, prediction questions, replay, and local progress.
- `tests/engine.test.mjs`: heap/queue behavior, an independent pathfinding reference across all sizes 4–32, movement and hint rules, and unreachable/zero-move cases.

BFS is O(V + E). Dijkstra is O((V + E) log V) with the indexed binary heap. Both use O(V) auxiliary algorithm space without trace capture. The Lab separately records replay events and frontier snapshots; those have additional time and memory costs and are excluded from the comparison timer. BFS ignores weights while searching; the displayed energy is the real terrain cost of its chosen route. Neighbor tie order is east, south, west, north.

Score starts at 100 on completion, adds coin bonuses, subtracts coins spent on hints, and subtracts 5 points per unit over the chapter's objective-specific optimum (moves or energy). Scores are floored at zero. The project uses original 2.5D artwork, not a Minecraft dependency.
