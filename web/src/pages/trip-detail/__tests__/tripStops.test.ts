import { describe, expect, it } from 'vitest';
import type { TripDaySummary } from '../../../resources/api/days/contract';
import type { TripItinerary } from '../../../resources/api/itineraries/contract';
import type { TripCart } from '../../../resources/api/trip-discovery/contract';
import { daysForDestination, leastBusyDay } from '../components/tripStops';

const days: TripDaySummary[] = [10, 11, 12, 13].map((day, index) => ({
  id: `d${index + 1}`,
  date: `2027-01-${day}`,
  departureTime: '08:00:00',
  returnTime: '20:00:00',
  activityCount: 0,
}));
const stop = (
  id: string,
  startDate: string,
  endDate: string,
  destinationId: string | null = 'destination',
): TripItinerary => ({
  id,
  tripId: 'trip',
  name: id,
  description: null,
  destinationId,
  startDate,
  endDate,
});
const ids = (list: TripDaySummary[]) => list.map(({ id }) => id);

describe('dias de cada destino', () => {
  const paraty = stop('paraty', '2027-01-11', '2027-01-12');

  it('usa só o período da parada e deixa o resto para o destino da viagem', () => {
    expect(ids(daysForDestination(days, [paraty], 'paraty'))).toEqual([
      'd2',
      'd3',
    ]);
    expect(ids(daysForDestination(days, [paraty]))).toEqual(['d1', 'd4']);
  });

  it('não tira dias da viagem por causa de uma parada sem destino', () => {
    const noDestination = stop('x', '2027-01-11', '2027-01-12', null);
    expect(daysForDestination(days, [noDestination])).toHaveLength(4);
  });

  it('usa a viagem toda quando as paradas cobrem todos os dias', () => {
    const all = stop('all', '2027-01-10', '2027-01-13');
    expect(daysForDestination(days, [all])).toHaveLength(4);
  });

  it('escolhe o dia mais vazio contando roteiro e carrinho', () => {
    const item = {
      id: 'i',
      name: 'Item',
      durationMinutes: 60,
      timeConstraint: 'FREE' as const,
    };
    const cart: TripCart = {
      unallocatedCount: 1,
      global: [],
      days: [{ dayId: 'd2', date: '2027-01-11', items: [item] }],
    };
    expect(leastBusyDay(days.slice(1, 3), cart)?.id).toBe('d3');
    expect(
      leastBusyDay([{ ...days[0], activityCount: 2 }, days[1]], cart)?.id,
    ).toBe('d2');
    expect(leastBusyDay([])).toBeUndefined();
  });
});
