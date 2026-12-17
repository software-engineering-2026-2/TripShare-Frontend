import { requestAuthenticated } from '../../client/tripshare';
import { apiRoutes } from '../paths';
import type {
  AddTripCartItem,
  ExploreCard,
  ExploreFilters,
  TripCart,
  TripCartItemAdded,
  TripCartItemTimeConstraintUpdated,
  TripCartItemUpdated,
  UpdateTripCartItem,
  UpdateTripCartItemTimeConstraint,
} from './contract';

export function getTripExplore(
  tripId: string,
  { category, itineraryId }: ExploreFilters,
  signal?: AbortSignal,
) {
  return requestAuthenticated<ExploreCard[]>(apiRoutes.trips.explore(tripId), {
    method: 'GET',
    query: {
      ...(category && { category }),
      ...(itineraryId && { itineraryId }),
    },
    signal,
  });
}

export function getTripCart(tripId: string, signal?: AbortSignal) {
  return requestAuthenticated<TripCart>(apiRoutes.trips.cartItems(tripId), {
    method: 'GET',
    signal,
  });
}

export function addTripCartItem(tripId: string, body: AddTripCartItem) {
  return requestAuthenticated<TripCartItemAdded>(
    apiRoutes.trips.cartItems(tripId),
    {
      method: 'POST',
      body,
    },
  );
}

export function updateTripCartItem(
  tripId: string,
  itemId: string,
  body: UpdateTripCartItem,
) {
  return requestAuthenticated<TripCartItemUpdated>(
    apiRoutes.trips.cartItem(tripId, itemId),
    { method: 'PATCH', body },
  );
}

export function updateTripCartItemTimeConstraint(
  tripId: string,
  itemId: string,
  body: UpdateTripCartItemTimeConstraint,
) {
  return requestAuthenticated<TripCartItemTimeConstraintUpdated>(
    apiRoutes.trips.cartItemTimeConstraint(tripId, itemId),
    { method: 'PUT', body },
  );
}

export function deleteTripCartItem(tripId: string, itemId: string) {
  return requestAuthenticated<void>(apiRoutes.trips.cartItem(tripId, itemId), {
    method: 'DELETE',
  });
}
