import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../../../providers/session';
import { tripDayKeys } from '../days/queries';
import { tripQueryKeys } from '../trips/tripQueryKeys';
import type { ExploreFilters } from './contract';
import { getTripCart, getTripExplore } from './services';

export const tripDiscoveryKeys = {
  explore: (uid: string | null, tripId: string) =>
    [...tripQueryKeys.detail(uid, tripId), 'explore'] as const,
  cart: (uid: string | null, tripId: string) =>
    [...tripQueryKeys.detail(uid, tripId), 'cart-items'] as const,
};

export function useTripExplore(
  tripId: string,
  filters: ExploreFilters,
  enabled = true,
) {
  const { uid } = useSession();
  return useQuery({
    queryKey: [...tripDiscoveryKeys.explore(uid, tripId), filters],
    queryFn: ({ signal }) => getTripExplore(tripId, filters, signal),
    enabled: Boolean(uid && tripId) && enabled,
  });
}

export function useTripCart(tripId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: tripDiscoveryKeys.cart(uid, tripId),
    queryFn: ({ signal }) => getTripCart(tripId, signal),
    enabled: Boolean(uid && tripId),
  });
}

export function useRefreshTripDiscovery(tripId: string) {
  const client = useQueryClient();
  const { uid } = useSession();

  return async function refresh(affected: 'cart' | 'explore' | 'schedule') {
    const updates = [
      client.invalidateQueries({
        queryKey: tripDiscoveryKeys.cart(uid, tripId),
      }),
    ];
    if (affected !== 'cart') {
      updates.push(
        client.invalidateQueries({
          queryKey: tripDiscoveryKeys.explore(uid, tripId),
        }),
      );
    }
    if (affected === 'schedule') {
      updates.push(
        client.invalidateQueries({ queryKey: tripDayKeys.all(uid, tripId) }),
      );
    }
    await Promise.all(updates);
  };
}
