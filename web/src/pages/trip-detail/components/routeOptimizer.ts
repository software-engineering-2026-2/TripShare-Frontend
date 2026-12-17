import type { ScheduledActivity } from '../../../resources/api/days/contract';
import { formatTime, toMinutes } from '../../../resources/api/trips/itinerary';
import { hasMapLocation } from './dayMapProjection';
import { estimateLeg } from './routeEstimate';

/** Até este número de pontos, a melhor ordem é calculada de forma exata. */
const EXACT_LIMIT = 9;
const MAX_ROUNDS = 200;

type Matrix = number[][];

/** Custo de um percurso aberto (sem voltar ao início). */
export function pathCost(order: number[], cost: Matrix) {
  let total = 0;
  for (let index = 1; index < order.length; index++)
    total += cost[order[index - 1]][order[index]];
  return total;
}

/**
 * Caixeiro viajante em caminho aberto, resolvido de forma exata por
 * programação dinâmica (Held-Karp): O(2^n · n²).
 */
export function exactPath(cost: Matrix): number[] {
  const n = cost.length;
  if (n <= 2) return [...Array(n).keys()];
  const full = (1 << n) - 1;
  const best = Array.from({ length: 1 << n }, () =>
    new Array<number>(n).fill(Infinity),
  );
  const parent = Array.from({ length: 1 << n }, () =>
    new Array<number>(n).fill(-1),
  );
  for (let node = 0; node < n; node++) best[1 << node][node] = 0;

  for (let mask = 1; mask <= full; mask++) {
    for (let last = 0; last < n; last++) {
      const current = best[mask][last];
      if (current === Infinity) continue;
      for (let next = 0; next < n; next++) {
        if (mask & (1 << next)) continue;
        const nextMask = mask | (1 << next);
        const candidate = current + cost[last][next];
        if (candidate < best[nextMask][next]) {
          best[nextMask][next] = candidate;
          parent[nextMask][next] = last;
        }
      }
    }
  }

  let last = 0;
  for (let node = 1; node < n; node++)
    if (best[full][node] < best[full][last]) last = node;
  const order: number[] = [];
  for (let mask = full; last >= 0;) {
    order.unshift(last);
    const previous = parent[mask][last];
    mask &= ~(1 << last);
    last = previous;
  }
  return order;
}

/** Heurística gulosa: sempre segue para o ponto mais próximo ainda não visitado. */
function nearestNeighbor(cost: Matrix, start: number) {
  const order = [start];
  const left = new Set(
    [...Array(cost.length).keys()].filter((i) => i !== start),
  );
  while (left.size) {
    const last = order[order.length - 1];
    let next = -1;
    for (const node of left)
      if (next < 0 || cost[last][node] < cost[last][next]) next = node;
    order.push(next);
    left.delete(next);
  }
  return order;
}

/**
 * Busca local com 2-opt (inverte trechos) e trocas de pares. Posições
 * marcadas em `locked` nunca mudam de lugar.
 */
export function improvePath(
  initial: number[],
  cost: Matrix,
  locked: boolean[] = [],
) {
  const order = [...initial];
  let best = pathCost(order, cost);
  const movable = (index: number) => !locked[index];

  for (
    let round = 0, improved = true;
    improved && round < MAX_ROUNDS;
    round++
  ) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        if (!movable(i) || !movable(j)) continue;
        const candidates: number[][] = [];
        const swapped = [...order];
        [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
        candidates.push(swapped);
        let segmentFree = true;
        for (let k = i; k <= j; k++) segmentFree &&= movable(k);
        if (segmentFree && j - i > 1)
          candidates.push([
            ...order.slice(0, i),
            ...order.slice(i, j + 1).reverse(),
            ...order.slice(j + 1),
          ]);
        for (const candidate of candidates) {
          const value = pathCost(candidate, cost);
          if (value < best - 1e-9) {
            order.splice(0, order.length, ...candidate);
            best = value;
            improved = true;
          }
        }
      }
    }
  }
  return order;
}

/** Melhor ordem de visita: exata quando possível, heurística nos demais casos. */
export function optimizeOrder(cost: Matrix, locked: boolean[] = []) {
  const n = cost.length;
  const identity = [...Array(n).keys()];
  if (locked.some(Boolean)) return improvePath(identity, cost, locked);
  let best = n <= EXACT_LIMIT ? exactPath(cost) : improvePath(identity, cost);
  for (let start = 0; n > EXACT_LIMIT && start < n; start++) {
    const candidate = improvePath(nearestNeighbor(cost, start), cost);
    if (pathCost(candidate, cost) < pathCost(best, cost)) best = candidate;
  }
  // O percurso vale o mesmo nos dois sentidos: começa perto do início atual.
  return best[0] > best[best.length - 1] ? best.reverse() : best;
}

export interface RouteSuggestion {
  /** Atividades na nova ordem, com horários de início recalculados. */
  activities: ScheduledActivity[];
  currentMinutes: number;
  optimizedMinutes: number;
}

/**
 * Sugere uma ordem de visita mais curta para o dia. Atividades sem
 * localização ou com restrição de horário permanecem nas suas posições.
 */
export function suggestRoute(
  activities: ScheduledActivity[],
): RouteSuggestion | null {
  if (activities.filter(hasMapLocation).length < 3) return null;
  const locked = activities.map(
    (activity) =>
      !hasMapLocation(activity) || activity.timeConstraint !== 'FREE',
  );
  if (locked.filter((value) => !value).length < 2) return null;

  // Custo entre posições: trechos com ponta sem localização não entram na conta.
  const points = activities.map((activity) =>
    hasMapLocation(activity) ? activity : null,
  );
  const cost = points.map((from, i) =>
    points.map((to, j) =>
      from && to && i !== j ? estimateLeg(from, to).minutes : 0,
    ),
  );
  const identity = [...activities.keys()];
  const order = optimizeOrder(cost, locked);
  const currentMinutes = pathCost(identity, cost);
  const optimizedMinutes = pathCost(order, cost);
  if (currentMinutes - optimizedMinutes < 3) return null;

  const reordered = order.map((index) => activities[index]);
  const scheduled = reschedule(reordered, activities[0].startsAt);
  return (
    scheduled && {
      activities: scheduled,
      currentMinutes,
      optimizedMinutes,
    }
  );
}

/** Recalcula os inícios em sequência, somando visitas e deslocamentos. */
function reschedule(activities: ScheduledActivity[], firstStart: string) {
  let clock = toMinutes(firstStart);
  const result: ScheduledActivity[] = [];
  for (const [index, activity] of activities.entries()) {
    const previous = activities[index - 1];
    if (previous)
      clock +=
        hasMapLocation(previous) && hasMapLocation(activity)
          ? estimateLeg(previous, activity).minutes
          : (activity.travelMinutes ?? 0);
    let start = clock;
    if (activity.timeConstraint === 'FIXED_START' && activity.constraintStart)
      start = toMinutes(activity.constraintStart);
    if (activity.timeConstraint === 'WINDOW' && activity.constraintStart)
      start = Math.max(clock, toMinutes(activity.constraintStart));
    if (start + activity.durationMinutes >= 24 * 60) return null;
    result.push({ ...activity, startsAt: formatTime(start), position: index });
    clock = start + activity.durationMinutes;
  }
  return result;
}
