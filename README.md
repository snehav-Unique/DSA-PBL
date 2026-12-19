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

1. In **Learning Lab**, select **Muddy Shortcut** at **n = 8** to load the full teaching map. Try the direct route or the grassy detour. Coins buy hints; energy tracks what you paid to enter terrain. A hint starts at your current tile.
2. Choose **Learning Lab → BFS**. Step through queue operations. Its least-moves route takes **4 moves, 16 energy**.
3. Switch to **Dijkstra** on the same map. Its least-energy route takes **6 moves, 6 energy**. The Compare view shows both paths and operation counts.
4. Open **Bridge Toll Lab**. This small map adds directed tolls. Dijkstra first queues the chest at **9**, then decreases its key to **3**, moving it ahead of the tile at **5**. Ordinary destination-only costs do not naturally produce decrease-key; the toll makes the operation observable.
5. Open **Custom Map**, pick a brush, and click tiles or use row and column inputs. Test a blocked goal or make a cheap detour. In the Lab, switch between **Paint map** to edit and **Test map** to run BFS or Dijkstra.

## Implementation

- `dist/engine.mjs`: implicit graph over a row-major grid, FIFO queue, indexed binary min-heap, settled set, distance and parent arrays, stack-based reconstruction, game and scoring rules.
- `dist/view.mjs`: dependency-free isometric Canvas renderer, picking and visual replay.
- `dist/app.mjs`: Adventure, Lab, Comparison, custom editing, prediction questions, replay, and local progress.
- `tests/engine.test.mjs`: heap/queue behavior, an independent pathfinding reference across all sizes 4–32, movement and hint rules, and unreachable/zero-move cases.

BFS is O(V + E). Dijkstra is O((V + E) log V) with the indexed binary heap. Both use O(V) auxiliary algorithm space without trace capture. The Lab separately records replay events and frontier snapshots; those have additional time and memory costs and are excluded from the comparison timer. BFS ignores weights while searching; the displayed energy is the real terrain cost of its chosen route. Neighbor tie order is east, south, west, north.

Score starts at 100 on completion, adds coin bonuses, subtracts coins spent on hints, and subtracts 5 points per unit over the chapter's objective-specific optimum (moves or energy). Scores are floored at zero. The project uses original 2.5D artwork, not a Minecraft dependency.

## Guided quest and practice

New players see the rules before starting a 6 × 6 guided quest. Open neighboring tiles glow; the gold tile is a free, shortest-move cue from your current position. After reaching the chest, choose Scout (6 × 6), Explorer (8 × 8), or Pathfinder (10 × 10). Adventure uses grass as the regular ground and at most two special tiles per board: one mud tile and one wall. The full terrain set, Bridge Toll Lab, custom editor, and sizes 4–32 are in the Learning Lab. Switching to Lab or Compare after a run keeps your current practice map until you select a different map or size.

### Data structures used in the implementation

| Structure | Job |
| --- | --- |
| Row-major array and implicit graph | Store terrain and generate four-way edges on demand. |
| FIFO queue | Expand BFS by distance from the current start; it also computes the tutorial cue. |
| Indexed binary min-heap | Pick the lowest tentative energy and support decrease-key in Dijkstra. |
| Distance array, typed parent array, and predecessor stack | Track costs and parents; reconstruct the final route. |
| Set | Track picked-up coins, seen predictions, highlighted tiles, and explored tiles. |
| Map | Store the ordered practice sizes and tentative tile costs shown during replay. |
| Keyed records | Keep personal bests and custom maps by chapter or size on this device. |

Practice shows the extra moves or energy a choice added, comparing it with an optimal route from the previous tile. Equally good choices get the same feedback. Free tutorial cues do not spend coins. Paid practice hints and energy accounting retain their existing rules.

Adventure projects a true 3D voxel scene through a perspective camera without a graphics dependency. The original avatar has a head, arms, legs and alternating step animation with small dust particles; reduced-motion mode skips both effects. The Lab keeps its clearer isometric algorithm overlay.

After a win, **See how the game solves it** starts a 3D replay immediately. Pause or step through it, or switch to the diagram for a more compact algorithm view.

The treasure screen immediately shows the score and offers the next challenge or the animated replay.
