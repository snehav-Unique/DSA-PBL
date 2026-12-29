/* BlockQuest pathfinding core (C11). No browser, HTTP or JS dependencies.
 * Grid vertices are row-major. Outgoing slots are E, S, W, N.
 * A zero edge cost means blocked. Positive costs are capped at 100.
 */
#include <stdint.h>

enum { MAX_SIDE=32, MAX_VERTICES=1024, MAX_EVENTS=8*MAX_VERTICES+2, INF=1073741824 };
enum { INIT=1, POP, PUSH, DECREASE, SKIP, FINISH, STACK_PUSH, STACK_POP };
enum { EVENT_FIELDS=9, RESULT_FIELDS=9 };
static int32_t weights[4*MAX_VERTICES], open_tile[MAX_VERTICES];
/* One array entry per tile: best cost and the previous tile on that route. */
static int32_t distance[MAX_VERTICES], parent[MAX_VERTICES];
/* Bitset: 32 checked flags fit in one unsigned 32-bit word. */
static uint32_t checked[MAX_VERTICES/32];
/* LIFO stack: push while walking backward; pop to produce the forward route. */
static int32_t path_stack[MAX_VERTICES];
static int stack_size;
static int32_t frontier[MAX_VERTICES], heap_index[MAX_VERTICES], sequence[MAX_VERTICES];
/* result slots: route length, moves, energy, inserts, processed, decrease-key,
 * peak frontier size, event count, snapshot entry count. */
static int32_t route[MAX_VERTICES], result[RESULT_FIELDS], events[MAX_EVENTS*EVENT_FIELDS];
static uint32_t snapshots[MAX_EVENTS*MAX_VERTICES];
static int head, tail, next_sequence, event_count, snapshot_count, snapshot_start, snapshot_size;
static int with_trace, use_heap;

/* These getters let the JS adapter read/write C memory through WebAssembly. */
int32_t *bq_weights(void) { return weights; }
int32_t *bq_open(void) { return open_tile; }
int32_t *bq_route(void) { return route; }
int32_t *bq_result(void) { return result; }
int32_t *bq_events(void) { return events; }
uint32_t *bq_snapshots(void) { return snapshots; }
uint32_t *bq_checked(void) { return checked; }

/* Tile u lives in word u/32, at bit position u%32. */
static int is_checked(int u) { return (checked[u/32] >> (u%32)) & 1u; }
static void mark_checked(int u) { checked[u/32] |= UINT32_C(1) << (u%32); }

/* Heap priority: cheaper cost first; earlier insertion breaks equal-cost ties. */
static int precedes(int u, int v) {
    return distance[u] < distance[v] ||
           (distance[u] == distance[v] && sequence[u] < sequence[v]);
}
/* Swap heap entries and update the index used for fast decrease-key. */
static void exchange(int a, int b) {
    int u=frontier[a], v=frontier[b];
    frontier[a]=v; frontier[b]=u;
    heap_index[u]=b; heap_index[v]=a;
}
/* A cheaper entry moves toward the root until heap order is restored. */
static void sift_up(int i) {
    while (i>0) {
        int p=(i-1)/2;
        if (!precedes(frontier[i],frontier[p])) break;
        exchange(i,p); i=p;
    }
}
/* BFS appends to a queue; Dijkstra appends and repairs its min-heap. */
static void insert(int u) {
    sequence[u]=next_sequence++;
    frontier[tail]=u;
    if (use_heap) { heap_index[u]=tail; sift_up(tail); }
    ++tail;
    ++result[3];  /* inserts */
    if (tail-head>result[6]) result[6]=tail-head;
}
/* Queue: remove oldest. Heap: remove cheapest, then repair downward. */
static int remove_next(void) {
    if (!use_heap) return frontier[head++]; /* FIFO dequeue */
    int u=frontier[0]; /* extract-min */
    heap_index[u]=-1;
    --tail;
    if (tail>0) {
        frontier[0]=frontier[tail]; heap_index[frontier[0]]=0;
        for (int i=0; 2*i+1<tail;) {
            int c=2*i+1;
            if (c+1<tail && precedes(frontier[c+1],frontier[c])) ++c;
            if (!precedes(frontier[c],frontier[i])) break;
            exchange(i,c); i=c;
        }
    }
    return u;
}
/* Save a real operation so the UI can replay what C actually did. */
static void emit(int type, int u, int d, int v, int old, int next, int weight, int changed) {
    if (!with_trace) return;
    if (changed) {
        snapshot_start=snapshot_count; snapshot_size=tail-head;
        for (int i=head;i<tail;++i) {
            int tile=frontier[i];
            /* low 10 bits: tile index; remaining bits: tentative distance */
            snapshots[snapshot_count++]=((uint32_t)distance[tile]<<10)|(uint32_t)tile;
        }
    }
    int32_t *e=&events[EVENT_FIELDS*event_count++];
    e[0]=type; e[1]=u; e[2]=d; e[3]=v; e[4]=old; e[5]=next; e[6]=weight;
    e[7]=snapshot_start; e[8]=snapshot_size;
}
/* Return one adjacent tile, or -1 if that direction leaves the board. */
static int neighbor(int n,int u,int direction) {
    switch (direction) {
        case 0: return u%n<n-1 ? u+1 : -1;
        case 1: return u/n<n-1 ? u+n : -1;
        case 2: return u%n>0 ? u-1 : -1;
        default: return u/n>0 ? u-n : -1;
    }
}
static int edge(int n,int u,int v) {
    for (int k=0;k<4;++k) if (neighbor(n,u,k)==v) return weights[4*u+k];
    return 0;
}
/* Expand the FIFO queue. First discovery gives minimum hop count. */

static void run_bfs(int n,int goal) {
    while (head<tail) {
        // u is the current tile index; d is its distance from the start.
        int u=remove_next(), d=distance[u];
        ++result[4]; mark_checked(u);
        // Record this visit for the visual replay.
        emit(POP,u,d,-1,-1,-1,0,1);
        if (u==goal) return;
        for (int k=0;k<4;++k) {
            int v=neighbor(n,u,k);
            if (v<0 || !open_tile[v] || is_checked(v) || !weights[4*u+k]) continue;
            /* BFS counts one move, regardless of the terrain's energy cost. */
            int candidate=d+1;
            if (distance[v]!=INF) { emit(SKIP,u,d,v,distance[v],candidate,1,0); continue; }
            distance[v]=candidate; parent[v]=u;
            insert(v); emit(PUSH,u,d,v,-1,candidate,1,1);
        }
    }
}
/* Extract the cheapest unsettled vertex and relax its weighted edges. */
static void run_dijkstra(int n,int goal) {
    // Continue until the priority queue is empty or the goal is extracted.
    while (tail>0) {
        int u=remove_next(), d=distance[u];
        ++result[4]; mark_checked(u);
        emit(POP,u,d,-1,-1,-1,0,1);
        if (u==goal) return;
        for (int k=0;k<4;++k) {
            int v=neighbor(n,u,k), weight=weights[4*u+k];
            if (v<0 || !open_tile[v] || is_checked(v) || !weight) continue;
            /* Relaxation: replace a known route only when this one is cheaper. */
            int old=distance[v], candidate=d+weight;
            if (candidate>=old) { emit(SKIP,u,d,v,old,candidate,weight,0); continue; }
            distance[v]=candidate; parent[v]=u;
            if (old==INF) {
                insert(v); emit(PUSH,u,d,v,-1,candidate,weight,1);
            } else {
                sift_up(heap_index[v]); ++result[5];
                emit(DECREASE,u,d,v,old,candidate,weight,1);
            }
        }
    }
}
/* Entry point: weighted=0 selects BFS; weighted=1 selects Dijkstra. */
int bq_solve(int n,int start,int goal,int weighted,int trace) {
    // valid board size
    if (n<4 || n>MAX_SIDE) return 0;
    // total cells
    int count=n*n;
    if (start<0 || start>=count || goal<0 || goal>=count) return 0;
    for (int i=0;i<4*count;++i) if (weights[i]<0 || weights[i]>100) return 0;
    head=tail=next_sequence=event_count=snapshot_count=snapshot_start=snapshot_size=stack_size=0;
    for (int i=0;i<MAX_VERTICES/32;++i) checked[i]=0;
    with_trace=trace; use_heap=weighted; // Store the caller's algorithm selection.
    for (int i=0;i<RESULT_FIELDS;++i) result[i]=0;
    result[1]=-1; result[2]=-1; /* no path: moves and energy */
    // Reset search state before checking whether the endpoints are usable.
    for (int i=0;i<count;++i) {
        distance[i]=INF; parent[i]=-1; heap_index[i]=-1;
    }
    if (open_tile[start] && open_tile[goal]) {
        distance[start]=0; insert(start);
        emit(INIT,start,0,-1,-1,-1,0,1);
        //here, use_heap is checked and if it is true it runs dijkstra
        if(use_heap)run_dijkstra(n,goal);else run_bfs(n,goal);
        if(is_checked(goal)){
            /* Push chest first, then each parent, ending with camp on top. */
            for(int v=goal;v!=-1;v=parent[v]){
                path_stack[stack_size++]=v;
                emit(STACK_PUSH,v,stack_size,-1,-1,-1,0,0);
            }
            /* Last in, first out: camp comes out first, then the route to chest. */
            int length=0;
            while(stack_size>0){
                int v=path_stack[--stack_size];
                route[length++]=v;
                emit(STACK_POP,v,stack_size,-1,-1,-1,0,0);
            }
            result[0]=length;result[1]=length-1;result[2]=0;
            for(int i=1;i<length;++i)result[2]+=edge(n,route[i-1],route[i]);
        }
    }
    emit(FINISH,result[0]?goal:-1,0,-1,-1,-1,0,0);
    result[7]=event_count; result[8]=snapshot_count;
    return 1;
}
