import { useQuery } from '@tanstack/react-query';
import { useSession } from '../../../providers/session';
import { tripQueryKeys } from '../trips/tripQueryKeys';
import { getTripDay, listTripDays } from './services';

export const tripDayKeys = {
  all: (uid: string | null, tripId: string) =>
    [...tripQueryKeys.detail(uid, tripId), 'days'] as const,
  detail: (uid: string | null, tripId: string, dayId: string) =>
    [...tripDayKeys.all(uid, tripId), dayId] as const,
};

export function useTripDays(tripId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: tripDayKeys.all(uid, tripId),
    queryFn: ({ signal }) => listTripDays(tripId, signal),
    enabled: Boolean(uid && tripId),
  });
}

export function useTripDay(tripId: string, dayId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: tripDayKeys.detail(uid, tripId, dayId),
    queryFn: ({ signal }) => getTripDay(tripId, dayId, signal),
    enabled: Boolean(uid && tripId && dayId),
  });
}
