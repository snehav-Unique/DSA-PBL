/* Standalone viva example: cc -std=c11 -O2 backend/pathfinder.c backend/demo.c -o blockquest-c */
#include <stdint.h>
#include <stdio.h>

int32_t *bq_weights(void);
int32_t *bq_open(void);
int32_t *bq_route(void);
int32_t *bq_result(void);
int32_t *bq_events(void);
uint32_t *bq_checked(void);
int bq_solve(int n,int start,int goal,int weighted,int trace);

/* Build a sample board, run both algorithms, and verify routes, stack, and bitset. */
static int run(int n,int start,int goal,int mud) {
    for (int u=0;u<n*n;++u) {
        int cell[4]={u%n<n-1?u+1:-1,u/n<n-1?u+n:-1,u%n>0?u-1:-1,u/n>0?u-n:-1};
        bq_open()[u]=1;
        for (int d=0;d<4;++d) bq_weights()[4*u+d]=cell[d]<0?0:cell[d]==mud?5:1;
    }
    printf("%dx%d, %s\n",n,n,mud<0?"Open Grassland":"Muddy Shortcut");
    for (int weighted=0;weighted<=1;++weighted) {
        /* trace=1 records the real stack pushes/pops for this terminal demo. */
        if(!bq_solve(n,start,goal,weighted,1))return 0;
        const int32_t *r=bq_result();
        printf("  %s: %d moves, %d energy, %d tiles processed\n    ",
               weighted?"Dijkstra (min-heap)":"BFS (FIFO queue)",(int)r[1],(int)r[2],(int)r[4]);
        for (int i=0;i<r[0];++i) {
            int v=bq_route()[i]; printf("%s(%d,%d)",i?" -> ":"",v/n+1,v%n+1);
        }
        puts("");
        int pushes=0,pops=0,checked=0;
        for(int i=0;i<r[7];++i){
            int type=bq_events()[9*i];
            if(type==7)++pushes; /* STACK_PUSH */
            if(type==8)++pops;   /* STACK_POP */
        }
        for(int u=0;u<n*n;++u)checked+=(bq_checked()[u/32]>>(u%32))&1u;
        printf("    Stack: %d pushes, %d pops (LIFO path reconstruction)\n",pushes,pops);
        printf("    Bitset: %d checked tiles; 128 bytes reserved for 1024 flags\n",checked);
        if(pushes!=r[0] || pops!=r[0] || checked!=r[4])return 0;
        if(mud<0 && (r[1]!=6 || r[2]!=6))return 0;
        if(mud>=0 && (r[1]!=(weighted?9:7)|| r[2]!=(weighted?9:11)))return 0;
    }
    return 1;
}
/* Run the grass and mud examples; exit with 0 only if both pass. */
int main(void) { return run(4,0,15,-1)&&run(8,32,39,36)?0:1; }
