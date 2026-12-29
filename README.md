# Block Routes

An original voxel-style pathfinding game. Reach the chest, then see how Breadth-First Search and Dijkstra solve the same map for different objectives.

## Run locally

No package install or keys. Use Node.js 20+.

```sh
npm test
npm run check
npm run dev
```

Open http://127.0.0.1:8000. The local server serves the same game and API as Vercel.
The game stores personal records and custom maps on the current device; it does
not require sign-in or use real-money currency.

**Run the algorithms directly in C** (no Node.js or browser):

```sh
cc -std=c11 -Wall -Wextra -O2 backend/pathfinder.c backend/demo.c -o blockquest-c
./blockquest-c
```

On Windows with GCC, use `gcc` and add `.exe` to the output name.
The example prints the routes and metrics for the 4×4 and 8×8 boards.

**Rebuild the WebAssembly artifact** after changing the C source:
install Clang with the wasm32 target and LLD, then run `npm run build:c`.
The generated `dist/pathfinder.wasm.mjs` is checked in so deployment needs
neither a native compiler nor a package install.

## Demo script

See [DEMO.md](DEMO.md) for the presentation walkthrough, keyboard controls,
backend code pointers, and viva questions.

1. Open **Learning Lab**. **Open Grassland** starts at **4 × 4**. Advance through nine short teaching steps, including the start and result. BFS reaches the chest in **6 moves**.
2. Pick **Muddy Shortcut**, set **n = 8**, then open **Compare**. BFS reaches the chest in **7 moves and 11 energy**. Dijkstra goes around the mud in **9 moves and 9 energy**.
3. In **Adventure**, play the guided quest or use a practice board. Reach the chest for a score, a next challenge, or a 3D replay.
4. Optional DSA extension: in the Lab select **Show every operation** for individual queue/heap steps and **Advanced: Bridge Toll Lab** for decrease-key. This is separate from the two main chapters.

## Frontend and C backend

- **`backend/pathfinder.c`** owns both algorithms. Read `run_bfs()` for the FIFO
  queue and minimum moves, and `run_dijkstra()` for the indexed binary min-heap,
  decrease-key, and minimum energy. The same file records teaching events and
  reconstructs the route using parent pointers.
- **`api/solve.js`** is the Vercel HTTP adapter. `POST /api/solve` validates a
  numeric board and runs both algorithms using the compiled C module on the
  server. Each result includes its route, moves, energy, operation counts, and
  replay trace. The adapter contains no search algorithm.
- **`dist/app.mjs`** is the browser driver. It renders the result and runs
  the lesson and replay. **`dist/engine.mjs`** holds board and game rules, not
  pathfinding. **`dist/c-solver.mjs`** only exchanges data with WebAssembly.
  Gameplay gives instant hints using the same compiled C module locally; the
  page indicates whether the lesson result came from the server or device.
  The local module also keeps the game playable if the API is unavailable.
- **`dist/view.mjs`** and **`dist/voxel.mjs`** draw the diagrams and 3D scene.
  The project uses original artwork and has no Minecraft dependency.

BFS is O(V + E). Dijkstra is O((V + E) log V) with the indexed heap on this
bounded-degree grid. Search uses O(V) working space without trace capture;
optional replay events and frontier snapshots take additional space. BFS ignores
edge weights when searching but reports the actual terrain energy for its path.
The cardinal neighbor order is east, south, west, north.

Score starts at 100 on completion, adds coin bonuses, subtracts coins spent on
hints, and subtracts 5 points per unit over the chapter's optimum (moves or
energy). Scores are floored at zero.

## Guided quest and practice

New players see the rules before starting a 6 × 6 guided quest. Open neighboring tiles glow; the gold tile is a free, shortest-move cue from your current position. After reaching the chest, choose Scout (6 × 6), Explorer (8 × 8), or Pathfinder (10 × 10). Adventure uses grass as the regular ground and at most two special tiles per board: one mud tile and one wall. Only two chapters are shown: Open Grassland and Muddy Shortcut. Larger sizes and the detailed algorithm trace are optional in the Learning Lab. Switching to Lab or Compare after a run keeps your current practice map until you select a different map or size.

### Data structures used in the implementation

| Structure | Job |
| --- | --- |
| Row-major array and implicit graph | Store terrain and generate four-way edges on demand. |
| FIFO queue | Expand BFS by distance from the current start; it also computes the tutorial cue. |
| Indexed binary min-heap | Pick the lowest tentative energy and support decrease-key in Dijkstra. |
| Distance array, parent array, and explicit LIFO stack | Track costs and parents; push the backward chain and pop the forward route in C. |
| C bitset | Store checked-tile flags in 128 bytes for up to 1,024 tiles. |
| Set | Track picked-up coins, seen predictions, highlighted tiles, and explored tiles. |
| Map | Store the ordered practice sizes and tentative tile costs shown during replay. |
| Keyed records | Keep personal bests and custom maps by chapter or size on this device. |

Practice shows the extra moves or energy a choice added, comparing it with an optimal route from the previous tile. Equally good choices get the same feedback. Free tutorial cues do not spend coins. Paid practice hints and energy accounting retain their existing rules.

Adventure projects a true 3D voxel scene through a perspective camera without a graphics dependency. The original avatar has a head, arms, legs and alternating step animation with small dust particles; reduced-motion mode skips both effects. The Lab keeps its clearer isometric algorithm overlay.

After a win, **See how the game solves it** starts a 3D replay immediately. Pause or step through it, or switch to the diagram for a more compact algorithm view.

The treasure screen immediately shows the score and offers the next challenge or the animated replay.

The default lesson groups BFS operations into distance waves and Dijkstra operations by equal path cost. A slower autoplay and a plain-English search log help in a viva. **Show every operation** restores individual queue and heap operations and data-structure details.

Open Learning Lab directly for the 4 × 4, 16-tile classroom demo. Explain BFS here first, then resize the grid or replay a larger Adventure board as an extension.

The 3D board can be rotated by dragging or using the Rotate left/right buttons. Rotation changes the camera, not the map or the player's progress.
