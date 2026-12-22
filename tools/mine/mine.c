// Elbow Room board miner: generates gardens, keeps the ones with a single answer, and solves each the way a person
// would (always the easiest deduction available), logging every step. Prints one JSON line per garden.
//   gcc -O3 -march=native -o mine mine.c && ./mine START COUNT > out.jsonl
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>

#define MAXN 10
#define MAXC (MAXN * MAXN)

static uint64_t rs;
static inline uint64_t rnd64(void) { uint64_t z = (rs += 0x9E3779B97F4A7C15ULL); z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL; z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL; return z ^ (z >> 31); }
static inline double rndf(void) { return (rnd64() >> 11) * (1.0 / 9007199254740992.0); }
static inline int rndi(int k) { return (int)(rndf() * k); }

static int n, N;
static int8_t bed[MAXC];
static int sol[MAXN];

// ---------- generation ----------
static int cols_[MAXN], usedc[MAXN];
static int place_go(int row) {
  if (row == n) return 1;
  int order[MAXN]; for (int i = 0; i < n; i++) order[i] = i;
  for (int i = n - 1; i > 0; i--) { int j = rndi(i + 1); int t = order[i]; order[i] = order[j]; order[j] = t; }
  for (int k = 0; k < n; k++) { int c = order[k];
    if (usedc[c] || (row > 0 && abs(cols_[row - 1] - c) < 2)) continue;
    usedc[c] = 1; cols_[row] = c; if (place_go(row + 1)) return 1; usedc[c] = 0; }
  return 0;
}
static void placement(void) { memset(usedc, 0, sizeof usedc); place_go(0); memcpy(sol, cols_, sizeof(int) * n); }

static void grow(void) {
  int size[MAXN]; double w[MAXN];
  for (int i = 0; i < N; i++) bed[i] = -1;
  for (int r = 0; r < n; r++) { bed[r * n + sol[r]] = r; size[r] = 1; w[r] = 0.25 + rndf() * rndf() * 3; }
  int left = N - n, fr[MAXC];
  while (left > 0) {
    double ww[MAXN], tot = 0;
    for (int b = 0; b < n; b++) { ww[b] = size[b] > n * 2.2 ? w[b] * 0.04 : w[b]; tot += ww[b]; }
    if (tot < 1e-9) break;
    double pick = rndf() * tot; int b = 0;
    for (; b < n - 1; b++) { pick -= ww[b]; if (pick <= 0) break; }
    int nf = 0;
    for (int i = 0; i < N; i++) { if (bed[i] != -1) continue; int x = i % n, y = i / n;
      if ((x > 0 && bed[i - 1] == b) || (x < n - 1 && bed[i + 1] == b) || (y > 0 && bed[i - n] == b) || (y < n - 1 && bed[i + n] == b)) fr[nf++] = i; }
    if (!nf) { w[b] *= 0.5; continue; }
    bed[fr[rndi(nf)]] = b; size[b]++; left--;
  }
}

static int found, cap, ans[2][MAXN], cc[MAXN], uc[MAXN], ub[MAXN];
static void sa_go(int row) {
  if (found >= cap) return;
  if (row == n) { memcpy(ans[found], cc, sizeof(int) * n); found++; return; }
  for (int c = 0; c < n; c++) { int b = bed[row * n + c];
    if (uc[c] || ub[b] || (row > 0 && abs(cc[row - 1] - c) < 2)) continue;
    uc[c] = ub[b] = 1; cc[row] = c; sa_go(row + 1); uc[c] = ub[b] = 0; }
}
static int solve_all(int k) { found = 0; cap = k; memset(uc, 0, sizeof uc); memset(ub, 0, sizeof ub); sa_go(0); return found; }

static int connected(int b) {
  int start = -1, count = 0; for (int i = 0; i < N; i++) if (bed[i] == b) { count++; if (start < 0) start = i; }
  if (start < 0) return 0;
  int seen[MAXC] = {0}, st[MAXC], sp = 0, got = 0; st[sp++] = start; seen[start] = 1;
  while (sp) { int i = st[--sp]; got++; int x = i % n; int nb[4] = { x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n };
    for (int k = 0; k < 4; k++) { int j = nb[k]; if (j >= 0 && j < N && !seen[j] && bed[j] == b) { seen[j] = 1; st[sp++] = j; } } }
  return got == count;
}
static int repair(int *alt) {
  int t[MAXN], nt = 0;
  for (int r = 0; r < n; r++) if (alt[r] != sol[r]) t[nt++] = r * n + alt[r];
  for (int i = nt - 1; i > 0; i--) { int j = rndi(i + 1); int x = t[i]; t[i] = t[j]; t[j] = x; }
  for (int k = 0; k < nt; k++) { int i = t[k], x = i % n, from = bed[i];
    int nb[4] = { x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n }, m = 0, c[4];
    for (int q = 0; q < 4; q++) if (nb[q] >= 0 && nb[q] < N && bed[nb[q]] != from) c[m++] = nb[q];
    for (int q = m - 1; q > 0; q--) { int j = rndi(q + 1); int x2 = c[q]; c[q] = c[j]; c[j] = x2; }
    for (int q = 0; q < m; q++) { bed[i] = bed[c[q]]; if (connected(from)) return 1; bed[i] = from; }
  }
  return 0;
}
static int make(void) {
  placement(); grow();
  for (int f = 0; f < 40; f++) {
    if (solve_all(2) == 1) break;
    int *alt = ans[0]; int same = 1; for (int r = 0; r < n; r++) if (ans[0][r] != sol[r]) same = 0;
    if (same) alt = ans[1];
    if (!repair(alt)) break;
  }
  return solve_all(2) == 1;
}

// ---------- the person-like solver ----------
// units 0..n-1 rows, n..2n-1 cols, 2n..3n-1 beds
static int ucell[3 * MAXN][MAXC], ulen[3 * MAXN];
static void build_units(void) {
  memset(ulen, 0, sizeof ulen);
  for (int i = 0; i < N; i++) { int x = i % n, y = i / n;
    ucell[y][ulen[y]++] = i; ucell[n + x][ulen[n + x]++] = i; int b = 2 * n + bed[i]; ucell[b][ulen[b]++] = i; }
}
static inline int unit_of(int type, int i) { return type == 0 ? i / n : type == 1 ? n + i % n : 2 * n + bed[i]; }

static void plant(int8_t *st, int i) {
  st[i] = 2; int x = i % n, y = i / n;
  for (int j = 0; j < N; j++) { if (st[j] != 0) continue; int xj = j % n, yj = j / n;
    if (xj == x || yj == y || bed[j] == bed[i] || (abs(xj - x) <= 1 && abs(yj - y) <= 1)) st[j] = 1; }
}
static int done_u(const int8_t *st, int u) { for (int k = 0; k < ulen[u]; k++) if (st[ucell[u][k]] == 2) return 1; return 0; }
static int open_u(const int8_t *st, int u, int *o) { int m = 0; for (int k = 0; k < ulen[u]; k++) if (st[ucell[u][k]] == 0) o[m++] = ucell[u][k]; return m; }
static int broken(const int8_t *st) { for (int u = 0; u < 3 * n; u++) if (!done_u(st, u)) { int o[MAXC]; if (!open_u(st, u, o)) return 1; } return 0; }
static int planted(const int8_t *st) { int c = 0; for (int i = 0; i < N; i++) c += st[i] == 2; return c; }

enum { K_SINGLE, K_CONFINED, K_CROWD, K_BLOCK, K_G2, K_G3, K_G4, K_TRIAL, K_N };


// Each finder counts how many distinct deductions of its kind exist (up to a cap) and applies the first if asked.
static int f_single(int8_t *st, int apply) {
  int cnt = 0, o[MAXC];
  for (int u = 0; u < 3 * n; u++) { if (done_u(st, u)) continue; if (open_u(st, u, o) == 1) { if (apply && !cnt) plant(st, o[0]); cnt++; if (apply) return 1; } }
  return cnt;
}
static int f_confined(int8_t *st, int apply) {
  int cnt = 0, o[MAXC];
  for (int u = 0; u < 3 * n; u++) { if (done_u(st, u)) continue; int m = open_u(st, u, o); if (!m) continue;
    int ut = u < n ? 0 : u < 2 * n ? 1 : 2;
    for (int t = 0; t < 3; t++) { if (t == ut) continue;
      int line = unit_of(t, o[0]), same = 1; for (int k = 1; k < m; k++) if (unit_of(t, o[k]) != line) { same = 0; break; }
      if (!same) continue;
      int any = 0; for (int k = 0; k < ulen[line]; k++) { int j = ucell[line][k]; if (st[j] != 0) continue; int in = 0; for (int q = 0; q < m; q++) if (o[q] == j) in = 1; if (!in) { any = 1; if (apply) st[j] = 1; } }
      if (any) { cnt++; if (apply) return 1; } } }
  return cnt;
}
static int f_crowd(int8_t *st, int apply) {
  int cnt = 0, o[MAXC];
  for (int u = 0; u < 3 * n; u++) { if (done_u(st, u)) continue; int m = open_u(st, u, o); if (m < 2 || m > 4) continue;
    int any = 0;
    for (int j = 0; j < N; j++) { if (st[j] != 0) continue; int inU = 0; for (int k = 0; k < ulen[u]; k++) if (ucell[u][k] == j) inU = 1; if (inU) continue;
      int all = 1, xj = j % n, yj = j / n; for (int q = 0; q < m; q++) { int xi = o[q] % n, yi = o[q] / n; if (abs(xi - xj) > 1 || abs(yi - yj) > 1) { all = 0; break; } }
      if (all) { any = 1; if (apply) st[j] = 1; } }
    if (any) { cnt++; if (apply) return 1; } }
  return cnt;
}
static int f_block(int8_t *st, int apply) {
  int cnt = 0; int8_t t[MAXC];
  for (int i = 0; i < N; i++) { if (st[i] != 0) continue; memcpy(t, st, N); plant(t, i);
    if (broken(t)) { cnt++; if (apply) { st[i] = 1; return 1; } } }
  return cnt;
}
static int g_us[MAXN], g_span[MAXN], g_nu, g_pick[4], g_A, g_B, g_k, g_cnt, g_apply;
static int8_t *g_st;
static int g_rec(int from, int depth, int mask) {
  if (depth == g_k) {
    if (__builtin_popcount(mask) != g_k) return 0;
    int any = 0;
    for (int b = 0; b < n; b++) if (mask & (1 << b)) { int line = g_B * n + b;
      for (int z = 0; z < ulen[line]; z++) { int j = ucell[line][z]; if (g_st[j] != 0) continue;
        int mine = 0, uj = unit_of(g_A, j); for (int w = 0; w < g_k; w++) if (uj == g_us[g_pick[w]]) mine = 1;
        if (!mine) { any = 1; if (g_apply) g_st[j] = 1; } } }
    if (any) { g_cnt++; if (g_apply) return 1; }
    return 0;
  }
  for (int q = from; q < g_nu; q++) {
    int m2 = mask | g_span[q]; if (__builtin_popcount(m2) > g_k) continue;
    g_pick[depth] = q; if (g_rec(q + 1, depth + 1, m2)) return 1;
  }
  return 0;
}
static int f_group(int8_t *st, int apply, int k) {
  int o[MAXC];
  static const int AB[4][2] = { { 2, 0 }, { 2, 1 }, { 0, 2 }, { 1, 2 } };
  g_cnt = 0; g_apply = apply; g_st = st; g_k = k;
  for (int g = 0; g < 4; g++) { g_A = AB[g][0]; g_B = AB[g][1]; g_nu = 0; int total = 0;
    for (int q = 0; q < n; q++) { int u = g_A * n + q; if (done_u(st, u)) continue; total++;
      int m = open_u(st, u, o), mask = 0;
      for (int z = 0; z < m; z++) mask |= 1 << (unit_of(g_B, o[z]) - g_B * n);
      if (__builtin_popcount(mask) <= k) { g_us[g_nu] = u; g_span[g_nu] = mask; g_nu++; } }
    if (k >= total) continue;
    if (g_rec(0, 0, 0)) return 1;
  }
  return g_cnt;
}
// trial: suppose a sapling here; easy steps (single/confined/crowd) run until something has nowhere to go
static int trial_len(const int8_t *st, int i) {
  int8_t t[MAXC]; memcpy(t, st, N); plant(t, i);
  for (int steps = 1; steps <= 12; steps++) {
    if (broken(t)) return steps;
    if (!(f_single(t, 1) || f_confined(t, 1) || f_crowd(t, 1))) return 0;
  }
  return 0;
}
static int f_trial(int8_t *st, int apply, int *len) {
  int best = 99, bi = -1, cnt = 0;
  for (int i = 0; i < N; i++) { if (st[i] != 0) continue; int L = trial_len(st, i); if (L) { cnt++; if (L < best) { best = L; bi = i; } } }
  if (bi >= 0) { *len = best; if (apply) st[bi] = 1; }
  return cnt;
}

typedef struct { int kind, options, extra, placed; } Step;

static int solve_trace(Step *tr, int *ntr) {
  int8_t st[MAXC] = {0}; int m = 0;
  while (planted(st) < n) {
    if (broken(st)) return 0;
    int kinds[K_N] = {0}, len = 0;
    Step s = { -1, 0, 0, 0 };
    int before = planted(st);
    if ((kinds[0] = f_single(st, 0))) { s.kind = K_SINGLE; s.options = kinds[0]; f_single(st, 1); }
    else if ((kinds[1] = f_confined(st, 0)) + (kinds[2] = f_crowd(st, 0))) {
      if (kinds[1]) { s.kind = K_CONFINED; f_confined(st, 1); } else { s.kind = K_CROWD; f_crowd(st, 1); }
      s.options = kinds[1] + kinds[2]; }
    else if ((kinds[3] = f_block(st, 0))) { s.kind = K_BLOCK; s.options = kinds[3]; f_block(st, 1); }
    else if ((kinds[4] = f_group(st, 0, 2))) { s.kind = K_G2; s.options = kinds[4]; f_group(st, 1, 2); }
    else if ((kinds[5] = f_group(st, 0, 3))) { s.kind = K_G3; s.options = kinds[5]; f_group(st, 1, 3); }
    else if ((kinds[6] = f_group(st, 0, 4))) { s.kind = K_G4; s.options = kinds[6]; f_group(st, 1, 4); }
    else if ((kinds[7] = f_trial(st, 0, &len))) { s.kind = K_TRIAL; s.options = kinds[7]; s.extra = len; f_trial(st, 1, &len); }
    else return 0;
    s.placed = planted(st) > before;
    if (m < 400) tr[m++] = s;
  }
  *ntr = m; return 1;
}

int main(int argc, char **argv) {
  long start = argc > 1 ? atol(argv[1]) : 0, count = argc > 2 ? atol(argv[2]) : 1000;
  static const int SZ[20] = { 5, 6, 6, 7, 7, 7, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 10, 10, 10, 10 };
  // "big" runs lean on 9x9 and 10x10, where the hardest gardens turn up
  static const int BIG[20] = { 7, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10, 10 };
  const int *sz = argc > 3 && !strcmp(argv[3], "big") ? BIG : SZ;
  Step tr[400]; int ntr;
  long made = 0;
  for (long id = start; made < count; id++) {
    rs = 0x5eed0000ULL + (uint64_t)id * 0x632BE59BD9B4E019ULL; rnd64();
    n = sz[rndi(20)]; N = n * n;
    if (!make()) continue;
    build_units();
    if (!solve_trace(tr, &ntr)) { made++; printf("{\"id\":%ld,\"n\":%d,\"solved\":false}\n", id, n); continue; }
    made++;
    printf("{\"id\":%ld,\"n\":%d,\"solved\":true,\"beds\":\"", id, n);
    for (int i = 0; i < N; i++) putchar('0' + bed[i]);
    printf("\",\"sol\":\""); for (int r = 0; r < n; r++) putchar('0' + sol[r]);
    printf("\",\"steps\":[");
    for (int k = 0; k < ntr; k++) printf("%s[%d,%d,%d,%d]", k ? "," : "", tr[k].kind, tr[k].options, tr[k].extra, tr[k].placed);
    printf("]}\n");
  }
  return 0;
}
