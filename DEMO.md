# PBL presentation guide

## Before presenting

Run `npm run ci`, then `npm run dev`. Open http://127.0.0.1:8000.
Close the first-run instructions if they appear. Use Learning Lab for the explanation.
The algorithms run from the checked-in C WebAssembly module, including when the server API is unavailable.

## A three-minute demonstration

1. Open **Learning Lab**. This resets to a 4 × 4 grass board with BFS selected.
   Say: “A tile is a graph vertex. Moving to an open neighbor is an edge.
   Our goal is to find a route from camp to chest.”
2. Press **Right arrow** a few times. Read the explanation beside the board.
   Say: “BFS uses a FIFO queue. It checks tiles zero moves away, then one,
   then two. The numbers count moves from camp, not the order of visits.”
3. Finish the replay. BFS finds **6 moves and 6 energy**.
   Select Dijkstra and explain: “Dijkstra uses a min-heap to choose the lowest
   total energy. Since all these tiles cost 1, both algorithms achieve the same totals.”
4. Choose **Try the mud example · 8 × 8**, then **Compare both routes**.
   BFS uses **7 moves / 11 energy**. Dijkstra uses **9 moves / 9 energy**.
   Say: “Mud costs 5 energy but is only one move. BFS takes fewer steps;
   Dijkstra takes two extra steps to save two energy.”
5. If asked for implementation details, return to Learning Lab and choose
   **Show every operation** to see the queue or heap and pseudocode.

Search colors show the computer considering possibilities, not the player walking.
Yellow means waiting, blue means checked, purple means current tile, and gold is the final route.
Right/Left step the lesson, R restarts, and Space plays/pauses when a button is not focused.
Arrow keys or WASD move the player in Adventure.

## Code to show in a viva

Open **Data structures in action · live C replay** in the Learning Lab.
Advance to see the parent table and checked bits change. Near the end, a stack
fills from chest to camp and empties to form the forward route. Choose
**Show every operation** to step through individual stack pushes and pops.

| Structure | Real job | C functions/arrays |
| --- | --- | --- |
| FIFO queue | BFS checks tiles in discovery order | `frontier`, `insert()`, `remove_next()` |
| Indexed min-heap | Dijkstra extracts the cheapest tile and updates priorities | `heap_index`, `sift_up()`, `exchange()` |
| Parent array | Remember where the best route came from | `parent[v] = u` |
| Explicit LIFO stack | Reverse the backward parent chain | `path_stack`, `stack_size` |
| Bitset | Store checked flags with one bit per tile | `checked`, `mark_checked()`, `is_checked()` |

For the bitset, tile 35 uses word `35 / 32 = 1`, bit `35 % 32 = 3`.
Setting this bit uses OR; testing it uses a right shift and AND with 1.
The fixed 1,024-tile capacity uses 128 bytes instead of a 4,096-byte int32 flag array.
Replay snapshots are separate and use additional memory.

The stack is an array with explicit push/pop operations. It is a data structure
used after BFS/Dijkstra finish searching, not an additional search algorithm.
The terminal `backend/demo.c` also prints and checks stack and bitset results.

- `backend/pathfinder.c`: `bq_solve()` initializes state and selects the algorithm.
- `run_bfs()`: `candidate = d + 1`, FIFO insertion and removal.
- `run_dijkstra()`: `candidate = d + weight`, relaxation and decrease-key.
- `parent[]`: reconstruct the route backward from the chest, then reverse it.
- `emit()`: record the actual algorithm events for the replay.
- `api/solve.js`: validate the request and run both searches.
- `dist/c-solver.mjs`: exchange arrays with compiled C using WebAssembly.
- `backend/demo.c`: run both algorithms without a browser.

## Common questions

- **Why two algorithms?** They optimize different objectives: moves versus energy.
- **Why not DFS?** DFS can find a route, but does not generally guarantee either optimum.
- **Why does BFS report energy?** It adds the real energy of its final route after searching; energy does not influence its choices.
- **Complexity?** BFS is O(V + E). Dijkstra with this indexed binary heap is O((V + E) log V). Search working space is O(V); optional replay recording needs additional memory.
- **Does Dijkstra support negative weights?** This project accepts only positive traversable edge costs. Zero marks a blocked edge.
- **Are the algorithms written in JavaScript?** No. Both are implemented in C, compiled to WebAssembly, and called through a JavaScript adapter.

## Publishing checks

GitHub Actions runs JavaScript/API tests and compiles/runs the native C demo.
Vercel runs `npm run ci` before serving `dist`. A Vercel project connected to this
repository handles deployments; the workflow does not contain deployment credentials.
