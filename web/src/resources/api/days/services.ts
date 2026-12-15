import { ApiError } from '../../client/http';
import { requestAuthenticated } from '../../client/tripshare';
import { apiRoutes } from '../paths';
import type {
  SaveTripDaysInput,
  SaveTripDaysResponse,
  TripDayResponse,
  TripDaysResponse,
  TripDayWarning,
} from './contract';

export function listTripDays(tripId: string, signal?: AbortSignal) {
  return requestAuthenticated<TripDaysResponse>(apiRoutes.trips.days(tripId), {
    method: 'GET',
    signal,
  });
}

export function getTripDay(
  tripId: string,
  dayId: string,
  signal?: AbortSignal,
) {
  return requestAuthenticated<TripDayResponse>(
    apiRoutes.trips.day(tripId, dayId),
    { method: 'GET', signal },
  );
}

export function saveTripDays(tripId: string, input: SaveTripDaysInput) {
  return requestAuthenticated<SaveTripDaysResponse>(
    apiRoutes.trips.days(tripId),
    { method: 'PUT', body: input },
  );
}

export function clearTripDay(tripId: string, dayId: string, revision: number) {
  return requestAuthenticated<void>(
    apiRoutes.trips.dayActivities(tripId, dayId),
    { method: 'DELETE', query: { confirm: true, revision } },
  );
}

export function getDayConfirmation(error: unknown, revision: number) {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const body = error.body as {
    revision?: number;
    confirmation?: string | null;
    warnings?: TripDayWarning[];
  } | null;
  if (
    body?.revision !== revision ||
    typeof body.confirmation !== 'string' ||
    !body.confirmation ||
    !Array.isArray(body.warnings)
  ) {
    return null;
  }

  return { token: body.confirmation, warnings: body.warnings };
}
