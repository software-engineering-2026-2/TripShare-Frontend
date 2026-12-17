import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getExternalPlace, getPlace, getPlaces, toPlace } from '../services';
import type { PlaceDetailResponse, PlaceResponse } from '../contract';

vi.hoisted(() => {
  vi.stubEnv('VITE_USE_MOCKS', 'false');
  vi.stubEnv('VITE_API_URL', 'http://api.test');
});

vi.mock('../../../auth/flow', () => ({
  getIdToken: vi.fn().mockResolvedValue('firebase-id-token'),
}));

const response: PlaceResponse = {
  id: '30000000-0000-0000-0000-000000000001',
  name: 'Museu do Amanhã',
  description: 'Museu de ciências.',
  address: 'Praça Mauá, 1, Centro',
  region: 'Rio de Janeiro',
  countryCode: 'BR',
  latitude: -22.8944,
  longitude: -43.1795,
};

const detail: PlaceDetailResponse = {
  placeId: response.id,
  source: 'FOURSQUARE',
  externalId: 'museum-1',
  name: response.name,
  category: 'Museum',
  placeType: 'MUSEUM',
  description: response.description,
  address: response.address,
  neighborhood: 'Centro',
  region: response.region,
  countryCode: response.countryCode,
  latitude: response.latitude,
  longitude: response.longitude,
  openingHours: [{ weekday: 2, opensAt: '22:00', closesAt: '01:30:00' }],
  openingHoursEstimated: false,
  estimatedDurationMinutes: 90,
  priceLevel: 2,
  photoUrl: 'https://example.test/museum.jpg',
};

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('catálogo de lugares', () => {
  it('usa apenas os campos disponíveis no DTO real', () => {
    const place = toPlace(response);
    expect(place).toEqual({
      id: response.id,
      name: response.name,
      address: response.address,
      neighborhood: null,
      description: response.description,
      coordinates: { latitude: -22.8944, longitude: -43.1795 },
      estimatedDurationMinutes: null,
      cost: null,
      categories: [],
      photo: null,
      openingHours: [],
      source: null,
    });
  });

  it('preserva campos nulos e coordenadas ausentes', () => {
    const place = toPlace({
      ...response,
      description: null,
      address: null,
      region: null,
      countryCode: null,
      latitude: null,
      longitude: null,
    });
    expect(place).toMatchObject({
      description: null,
      address: null,
      coordinates: null,
    });
  });

  it('consulta o catálogo da viagem com paginação e token', async () => {
    const page = {
      content: [response],
      page: 1,
      size: 20,
      totalElements: 21,
      totalPages: 2,
      last: true,
    };
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(page), { status: 200 }),
    );

    await expect(getPlaces('trip-1', 1, 20)).resolves.toEqual({
      ...page,
      content: [toPlace(response)],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api.test/trips/trip-1/places?page=1&size=20',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer firebase-id-token' },
      }),
    );
  });

  it('consulta os detalhes de um local catalogado e preserva horários noturnos', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(detail), { status: 200 }));
    const { signal } = new AbortController();

    await expect(getPlace(response.id, signal)).resolves.toMatchObject({
      id: response.id,
      categories: ['MUSEUM'],
      neighborhood: detail.neighborhood,
      photo: { url: detail.photoUrl },
      openingHours: [{ ...detail.openingHours[0], closesNextDay: true }],
      cost: 'Nível 2 de 4',
      source: 'Foursquare',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `http://api.test/places/${response.id}`,
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer firebase-id-token' },
      }),
    );
  });

  it('consulta detalhes externos de um local que ainda não foi catalogado', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      ...detail,
      placeId: null,
      openingHoursEstimated: true,
      estimatedDurationMinutes: null,
      priceLevel: null,
    }), { status: 200 }));

    await expect(getExternalPlace('FOURSQUARE', 'museum-1')).resolves.toMatchObject({
      id: null,
      openingHoursEstimated: true,
      estimatedDurationMinutes: null,
      cost: null,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://api.test/places/external/FOURSQUARE/museum-1',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer firebase-id-token' },
      }),
    );
  });
});
