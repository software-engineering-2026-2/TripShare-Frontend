import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../../../providers/session';
import type { DestinationSearch } from './contract';
import { createDestination, searchDestinations } from './services';

const searchKey = (uid: string | null) =>
  ['destinations', uid, 'search'] as const;
export const destinationSaveKey = ['destinations', 'save'] as const;

export function useDestinationSearch(input: DestinationSearch | null) {
  const { uid } = useSession();
  return useQuery({
    queryKey: [...searchKey(uid), input],
    queryFn: ({ signal }) => {
      if (!input) throw new Error('Busca de destino não informada.');
      return searchDestinations(input, signal);
    },
    enabled: Boolean(uid && input),
  });
}

export function useDestinationSave() {
  const client = useQueryClient();
  const { uid } = useSession();
  return useMutation({
    mutationKey: destinationSaveKey,
    mutationFn: createDestination,
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: searchKey(uid),
        refetchType: 'none',
      });
    },
  });
}
