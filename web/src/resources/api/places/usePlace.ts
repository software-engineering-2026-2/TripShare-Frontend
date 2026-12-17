import { retryRead } from '../../../commons/react-query/queryClient';
import { USE_MOCKS } from '../../../commons/config/env';
import { useQuery } from '@tanstack/react-query';
import { ApiError, getApiMessage } from '../../client/http';
import { getExternalPlace, getPlace } from './services';
import { useSession } from '../../../providers/session';

// 404 (não encontrado) ou 410 (removido): o local saiu do catálogo.
export function isPlaceRemovedError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 410 ||
      (error.status === 404 &&
        (getApiMessage(error) === 'Place not found' ||
          (USE_MOCKS && error.body === null))))
  );
}

export function usePlace(id: string, enabled: boolean) {
  const { uid } = useSession();
  return useQuery({
    queryKey: ['places', uid, 'detail', id],
    queryFn: ({ signal }) => getPlace(id, signal),
    enabled: (USE_MOCKS || Boolean(uid)) && enabled,
    retry: retryRead,
  });
}

export function useExternalPlace(source: 'FOURSQUARE', externalId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: ['places', uid, 'external', source, externalId],
    queryFn: ({ signal }) => getExternalPlace(source, externalId, signal),
    enabled: Boolean(uid && externalId),
    retry: retryRead,
  });
}
