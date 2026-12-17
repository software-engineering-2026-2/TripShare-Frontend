import { requestAuthenticated } from '../../client/tripshare';
import { ApiTransportError, type ApiPage } from '../../client/http';
import { apiRoutes } from '../paths';
import { USE_MOCKS } from '../../../commons/config/env';
import { mockGetPlace, mockGetPlaces } from './mock';

import type {
  Place,
  PlaceDetail,
  PlaceDetailResponse,
  PlaceResponse,
  PlacesPage,
} from './contract';
import { CATEGORY_LABELS } from './placeFormat';

function toPlaceDetails(response: PlaceDetailResponse): PlaceDetail {
  const categories = Object.keys(CATEGORY_LABELS) as Place['categories'];
  const category = categories.find((value) => value === response.placeType);
  return {
    id: response.placeId,
    name: response.name,
    categories: category ? [category] : [],
    category: response.category,
    neighborhood: response.neighborhood,
    photo: response.photoUrl ? { url: response.photoUrl, altText: null } : null,
    openingHours: response.openingHours.map((hours) => ({
      ...hours,
      closesNextDay: hours.closesAt < hours.opensAt,
    })),
    openingHoursEstimated: response.openingHoursEstimated,
    description: response.description,
    coordinates:
      response.latitude != null && response.longitude != null
        ? { latitude: response.latitude, longitude: response.longitude }
        : null,
    address: response.address,
    estimatedDurationMinutes: response.estimatedDurationMinutes,
    cost: response.priceLevel == null ? null : `Nível ${response.priceLevel} de 4`,
    source: response.source === 'FOURSQUARE' ? 'Foursquare' : response.source,
  };
}

export function toPlace(response: PlaceResponse): Place {
  return {
    id: response.id,
    name: response.name,
    categories: [],
    // O DTO não traz bairro, duração nem custo; region e countryCode ainda não são exibidos.
    neighborhood: null,
    photo: null,
    openingHours: [],
    description: response.description,
    coordinates:
      response.latitude != null && response.longitude != null
        ? { latitude: response.latitude, longitude: response.longitude }
        : null,
    address: response.address,
    estimatedDurationMinutes: null,
    cost: null,
    source: null,
  };
}

export async function getPlaces(
  tripId: string,
  page = 0,
  size = 20,
  signal?: AbortSignal,
): Promise<PlacesPage> {
  if (USE_MOCKS) return mockGetPlaces(page, size);

  const response = await requestAuthenticated<ApiPage<PlaceResponse>>(
    apiRoutes.trips.places(tripId),
    {
      method: 'GET',
      query: { page, size },
      signal,
    },
  );

  return { ...response, content: response.content.map(toPlace) };
}

export async function getPlace(id: string, signal?: AbortSignal): Promise<Place> {
  if (USE_MOCKS) return mockGetPlace(id);

  const response = await requestAuthenticated<PlaceDetailResponse>(
    apiRoutes.places.detail(id),
    { method: 'GET', signal },
  );
  if (!response.placeId) throw new ApiTransportError('response', response);
  return { ...toPlaceDetails(response), id: response.placeId };
}

export async function getExternalPlace(
  source: 'FOURSQUARE',
  externalId: string,
  signal?: AbortSignal,
): Promise<PlaceDetail> {
  const response = await requestAuthenticated<PlaceDetailResponse>(
    apiRoutes.places.external(source, externalId),
    { method: 'GET', signal },
  );
  return toPlaceDetails(response);
}
