import { requestAuthenticated } from '../../client/tripshare';
import { apiRoutes } from '../paths';
import type {
  CreateDestinationInput,
  Destination,
  DestinationOption,
  DestinationSearch,
} from './contract';

export function searchDestinations(
  { query, country, more = false }: DestinationSearch,
  signal?: AbortSignal,
): Promise<DestinationOption[]> {
  return requestAuthenticated(apiRoutes.destinations.search, {
    method: 'GET',
    query: { query, ...(country && { country }), more },
    signal,
  });
}

export function createDestination(
  body: CreateDestinationInput,
): Promise<Destination> {
  return requestAuthenticated(apiRoutes.destinations.create, {
    method: 'POST',
    body,
  });
}
