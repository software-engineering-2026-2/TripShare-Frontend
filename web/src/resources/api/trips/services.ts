import { USE_MOCKS } from '../../../commons/config/env';
import type { ApiPage } from '../../client/http';
import { requestAuthenticated } from '../../client/tripshare';
import { apiRoutes } from '../paths';
import {
  mockCreateTrip,
  mockDeleteTrip,
  mockGetTrip,
  mockGetTripActivities,
  mockGetTripDeletionPreview,
  mockGetTrips,
  mockUpdateTrip,
} from './mock';

import type {
  CreateTripInput,
  UpdateTripInput,
  Trip,
  TripDeletionPreview,
  TripActivities,
  TripResponse,
  TripsPage,
} from './contract';

function toTrip(response: TripResponse): Trip {
  return {
    id: response.id,
    name: response.name,
    origin: response.origin,
    startDate: response.startDate,
    endDate: response.endDate,
    durationDays: response.durationDays,
    destination: response.destination ?? null,
  };
}

export async function getTrips(
  page = 0,
  size = 20,
  signal?: AbortSignal,
): Promise<TripsPage> {
  if (USE_MOCKS) return mockGetTrips(page, size);
  const response = await requestAuthenticated<ApiPage<TripResponse>>(
    apiRoutes.trips.list,
    { method: 'GET', query: { page, size }, signal },
  );
  return { ...response, content: response.content.map(toTrip) };
}

export async function getTrip(id: string, signal?: AbortSignal): Promise<Trip> {
  if (USE_MOCKS) return mockGetTrip(id);
  return toTrip(
    await requestAuthenticated<TripResponse>(apiRoutes.trips.detail(id), {
      method: 'GET',
      signal,
    }),
  );
}

export function getTripActivities(
  tripId: string,
): Promise<TripActivities | null> {
  // TODO(backend): GET /trips/{id}/activities ainda não está disponível.
  return USE_MOCKS ? mockGetTripActivities(tripId) : Promise.resolve(null);
}

export async function createTrip(input: CreateTripInput): Promise<Trip> {
  if (USE_MOCKS) return mockCreateTrip(input);
  return toTrip(
    await requestAuthenticated<TripResponse>(apiRoutes.trips.create, {
      method: 'POST',
      body: input,
    }),
  );
}

export async function updateTrip(
  id: string,
  input: UpdateTripInput,
): Promise<Trip> {
  if (USE_MOCKS) return mockUpdateTrip(id, input);
  return toTrip(
    await requestAuthenticated<TripResponse>(apiRoutes.trips.update(id), {
      method: 'PATCH',
      body: input,
    }),
  );
}

export async function getTripDeletionPreview(
  id: string,
  page = 0,
  size = 20,
  signal?: AbortSignal,
): Promise<TripDeletionPreview> {
  if (USE_MOCKS) return mockGetTripDeletionPreview(id, page, size);
  return requestAuthenticated<TripDeletionPreview>(
    apiRoutes.trips.deletePreview(id),
    {
      method: 'GET',
      query: { page, size },
      signal,
    },
  );
}

export async function deleteTrip(id: string): Promise<void> {
  if (USE_MOCKS) return mockDeleteTrip(id);
  await requestAuthenticated<void>(apiRoutes.trips.delete(id), {
    method: 'DELETE',
    query: { confirm: true },
  });
}
