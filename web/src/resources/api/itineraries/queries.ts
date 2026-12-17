import { useQuery } from '@tanstack/react-query';
import { useSession } from '../../../providers/session';
import { tripQueryKeys } from '../trips/tripQueryKeys';
import { getTripItinerary, listTripItineraries } from './services';

const PAGE_SIZE = 20;

export const tripItineraryKeys = {
  all: (uid: string | null, tripId: string) =>
    [...tripQueryKeys.detail(uid, tripId), 'itineraries'] as const,
  list: (uid: string | null, tripId: string, page: number, size: number) =>
    [...tripItineraryKeys.all(uid, tripId), 'list', page, size] as const,
  detail: (uid: string | null, tripId: string, itineraryId: string) =>
    [...tripItineraryKeys.all(uid, tripId), itineraryId] as const,
};

export function useTripItineraries(tripId: string, page = 0, size = PAGE_SIZE) {
  const { uid } = useSession();
  return useQuery({
    queryKey: tripItineraryKeys.list(uid, tripId, page, size),
    queryFn: ({ signal }) => listTripItineraries(tripId, page, size, signal),
    enabled: Boolean(uid && tripId),
  });
}

export function useTripItinerary(tripId: string, itineraryId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: tripItineraryKeys.detail(uid, tripId, itineraryId),
    queryFn: ({ signal }) => getTripItinerary(tripId, itineraryId, signal),
    enabled: Boolean(uid && tripId && itineraryId),
  });
}
