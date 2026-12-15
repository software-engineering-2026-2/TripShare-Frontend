import { requestAuthenticated } from '../../client/tripshare';
import { apiRoutes } from '../paths';
import type {
  CreateTripItineraryInput,
  TripItinerary,
  TripItineraryPage,
  UpdateTripItineraryInput,
} from './contract';

export function listTripItineraries(
  tripId: string,
  page = 0,
  size = 20,
  signal?: AbortSignal,
) {
  return requestAuthenticated<TripItineraryPage>(
    apiRoutes.trips.itineraries(tripId),
    { method: 'GET', query: { page, size }, signal },
  );
}

export function getTripItinerary(
  tripId: string,
  itineraryId: string,
  signal?: AbortSignal,
) {
  return requestAuthenticated<TripItinerary>(
    apiRoutes.trips.itinerary(tripId, itineraryId),
    { method: 'GET', signal },
  );
}

export function createTripItinerary(
  tripId: string,
  input: CreateTripItineraryInput,
) {
  return requestAuthenticated<TripItinerary>(
    apiRoutes.trips.itineraries(tripId),
    { method: 'POST', body: input },
  );
}

export function updateTripItinerary(
  tripId: string,
  itineraryId: string,
  input: UpdateTripItineraryInput,
) {
  return requestAuthenticated<TripItinerary>(
    apiRoutes.trips.itinerary(tripId, itineraryId),
    { method: 'PATCH', body: input },
  );
}

export function deleteTripItinerary(tripId: string, itineraryId: string) {
  return requestAuthenticated<void>(
    apiRoutes.trips.itinerary(tripId, itineraryId),
    { method: 'DELETE', query: { confirm: true } },
  );
}
