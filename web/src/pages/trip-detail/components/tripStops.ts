import type { TripDaySummary } from '../../../resources/api/days/contract';
import type { TripItinerary } from '../../../resources/api/itineraries/contract';
import type { TripCart } from '../../../resources/api/trip-discovery/contract';

function shortDate(date: string) {
  const [, month, day] = date.split('-');
  return `${day}/${month}`;
}

/** "11/01" ou "11/01 – 13/01". */
export function formatStopPeriod({
  startDate,
  endDate,
}: Pick<TripItinerary, 'startDate' | 'endDate'>) {
  return startDate === endDate
    ? shortDate(startDate)
    : `${shortDate(startDate)} – ${shortDate(endDate)}`;
}

/** Paradas cujo período inclui a data; elas podem se sobrepor. */
export function stopsOn(stops: TripItinerary[], date: string) {
  return stops.filter(
    ({ startDate, endDate }) => startDate <= date && date <= endDate,
  );
}

/** Paradas com destino: são elas que têm atrações próprias no Explorar. */
export function explorableStops(stops: TripItinerary[]) {
  return stops.filter(({ destinationId }) => destinationId);
}

/**
 * Dias em que faz sentido visitar um destino. Na parada, só os dias dela. No
 * destino da viagem, os dias fora das paradas, ou todos se não sobrar nenhum.
 */
export function daysForDestination<Day extends { date: string }>(
  days: Day[],
  stops: TripItinerary[],
  stopId?: string,
) {
  const stop = stops.find(({ id }) => id === stopId);
  if (stop) return days.filter(({ date }) => stopsOn([stop], date).length > 0);
  const away = explorableStops(stops);
  const free = days.filter(({ date }) => stopsOn(away, date).length === 0);
  return free.length > 0 ? free : days;
}

/** Dia com menos visitas, somando o roteiro e o que já está reservado. */
export function leastBusyDay(days: TripDaySummary[], cart?: TripCart) {
  const load = (day: TripDaySummary) =>
    day.activityCount +
    (cart?.days.find(({ dayId }) => dayId === day.id)?.items.length ?? 0);
  return days.reduce<TripDaySummary | undefined>(
    (best, day) => (!best || load(day) < load(best) ? day : best),
    undefined,
  );
}
