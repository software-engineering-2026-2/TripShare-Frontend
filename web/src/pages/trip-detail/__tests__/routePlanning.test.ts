import { describe, expect, it } from 'vitest';
import type { ScheduledActivity } from '../../../resources/api/days/contract';
import {
  estimateLeg,
  formatDistance,
  haversineKm,
} from '../components/routeEstimate';
import {
  exactPath,
  improvePath,
  optimizeOrder,
  pathCost,
  suggestRoute,
} from '../components/routeOptimizer';

function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
      (rest) => [item, ...rest],
    ),
  );
}

function matrix(points: [number, number][]) {
  return points.map(([x1, y1]) =>
    points.map(([x2, y2]) => Math.hypot(x2 - x1, y2 - y1)),
  );
}

const points: [number, number][] = [
  [0, 0],
  [5, 1],
  [1, 4],
  [6, 6],
  [2, 9],
  [8, 2],
  [4, 4],
];

describe('estimativa de deslocamento', () => {
  it('calcula a distância pela fórmula de haversine', () => {
    // Um grau de latitude mede cerca de 111,2 km.
    expect(
      haversineKm({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 }),
    ).toBeCloseTo(111.19, 1);
  });

  it('faz trechos curtos a pé e trechos longos de carro', () => {
    const near = estimateLeg(
      { latitude: 0, longitude: 0 },
      { latitude: 0.005, longitude: 0 },
    );
    expect(near).toMatchObject({ mode: 'walk', minutes: 10 });
    expect(formatDistance(near.distanceKm)).toBe('751 m');

    const far = estimateLeg(
      { latitude: -22.9519, longitude: -43.2105 },
      { latitude: -22.9711, longitude: -43.1822 },
    );
    expect(far.mode).toBe('drive');
    expect(far.distanceKm).toBeGreaterThan(
      haversineKm(
        { latitude: -22.9519, longitude: -43.2105 },
        { latitude: -22.9711, longitude: -43.1822 },
      ),
    );
  });
});

describe('ordem de visita (caixeiro viajante)', () => {
  it('encontra o percurso ótimo com Held-Karp', () => {
    const cost = matrix(points);
    const best = Math.min(
      ...permutations([...points.keys()]).map((order) => pathCost(order, cost)),
    );
    expect(pathCost(exactPath(cost), cost)).toBeCloseTo(best, 9);
  });

  it('melhora o percurso com 2-opt sem mover posições travadas', () => {
    const cost = matrix(points);
    const initial = [...points.keys()];
    const locked = [false, false, false, true, false, false, false];
    const improved = improvePath(initial, cost, locked);

    expect(improved[3]).toBe(3);
    expect([...improved].sort()).toEqual(initial);
    expect(pathCost(improved, cost)).toBeLessThan(pathCost(initial, cost));
  });

  it('usa a heurística quando há muitos pontos e mantém o sentido do início', () => {
    const many: [number, number][] = Array.from({ length: 12 }, (_, i) => [
      i % 2 ? 10 - i : i,
      i,
    ]);
    const cost = matrix(many);
    const order = optimizeOrder(cost);
    expect(new Set(order).size).toBe(12);
    expect(pathCost(order, cost)).toBeLessThanOrEqual(
      pathCost([...many.keys()], cost),
    );
    expect(order[0]).toBeLessThan(order[order.length - 1]);
  });
});

describe('sugestão de rota do dia', () => {
  const base: ScheduledActivity = {
    id: 'a',
    name: 'A',
    latitude: -8,
    longitude: -34.88,
    startsAt: '09:00:00',
    endsAt: '2030-01-12T10:00:00',
    durationMinutes: 60,
    position: 0,
    locationPending: false,
    estimatePending: false,
    timeConstraint: 'FREE',
  };
  const at = (id: string, latitude: number, extra = {}) => ({
    ...base,
    id,
    name: id,
    latitude,
    ...extra,
  });

  it('não sugere nada quando a ordem atual já é a melhor', () => {
    expect(
      suggestRoute([at('A', -8), at('B', -8.1), at('C', -8.2)]),
    ).toBeNull();
  });

  it('mantém atividades com horário fixo e recalcula os horários', () => {
    const suggestion = suggestRoute([
      at('A', -8),
      at('C', -8.2),
      at('B', -8.1),
      at('Fixo', -8.3, {
        timeConstraint: 'FIXED_START',
        constraintStart: '18:00',
      }),
    ]);

    expect(suggestion?.activities.map(({ name }) => name)).toEqual([
      'A',
      'B',
      'C',
      'Fixo',
    ]);
    expect(suggestion?.activities.at(-1)?.startsAt).toBe('18:00');
    expect(suggestion!.optimizedMinutes).toBeLessThan(
      suggestion!.currentMinutes,
    );
  });
});
