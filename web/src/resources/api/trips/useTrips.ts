import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../../../providers/session';
import { USE_MOCKS } from '../../../commons/config/env';
import {
  createTrip,
  deleteTrip,
  getTrip,
  getTripActivities,
  getTripDeletionPreview,
  getTrips,
  updateTrip,
} from './services';
import type { CreateTripInput, UpdateTripInput } from './contract';
import { isTripAccessError } from './tripAccessError';
import { tripQueryKeys } from './tripQueryKeys';

export function useTrips(page = 0, size = 20) {
  const { uid } = useSession();
  return useQuery({
    queryKey: tripQueryKeys.page(uid, page, size),
    queryFn: ({ signal }) => getTrips(page, size, signal),
    enabled: USE_MOCKS || Boolean(uid),
  });
}

export function useTrip(id: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: tripQueryKeys.detail(uid, id),
    queryFn: ({ signal }) => getTrip(id, signal),
    enabled: Boolean(id) && (USE_MOCKS || Boolean(uid)),
  });
}

export function useTripActivities(tripId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: [...tripQueryKeys.detail(uid, tripId), 'activities'],
    queryFn: () => getTripActivities(tripId),
    enabled: USE_MOCKS && Boolean(tripId),
  });
}

function useTripsCache() {
  const client = useQueryClient();
  const { uid } = useSession();
  const listKey = tripQueryKeys.list(uid);

  async function refreshList() {
    await client.cancelQueries({ queryKey: listKey });
    await client.invalidateQueries({ queryKey: listKey });
  }

  function onAccessError(error: unknown) {
    if (isTripAccessError(error)) void refreshList();
  }

  return { client, uid, refreshList, onAccessError };
}

export function useTripActions() {
  const { client, uid, refreshList, onAccessError } = useTripsCache();

  async function create(input: CreateTripInput) {
    const trip = await createTrip(input);
    void refreshList();
    return trip;
  }

  async function update(id: string, input: UpdateTripInput) {
    try {
      const trip = await updateTrip(id, input);
      void refreshList();
      void client.invalidateQueries({
        queryKey: tripQueryKeys.detail(uid, trip.id),
      });
    } catch (error) {
      onAccessError(error);
      throw error;
    }
  }

  async function removeTrip(id: string) {
    try {
      await deleteTrip(id);
      void refreshList();
      client.removeQueries({ queryKey: tripQueryKeys.detail(uid, id) });
    } catch (error) {
      onAccessError(error);
      throw error;
    }
  }

  return { create, update, remove: removeTrip };
}

const PREVIEW_SIZE = 20;

export function useTripDeletionPreview(id: string | undefined, page: number) {
  const { uid, onAccessError } = useTripsCache();
  return useQuery({
    queryKey: [
      ...tripQueryKeys.detail(uid, id),
      'delete-preview',
      page,
      PREVIEW_SIZE,
    ],
    queryFn: async ({ signal }) => {
      if (!id) throw new Error('Viagem não selecionada.');
      try {
        return await getTripDeletionPreview(id, page, PREVIEW_SIZE, signal);
      } catch (error) {
        onAccessError(error);
        throw error;
      }
    },
    enabled: Boolean(id),
    gcTime: 0,
  });
}
