import type { ApiPage } from '../../client/http';

export type PlaceCategory =
  'BEACH' | 'TRAIL' | 'RESTAURANT' | 'CAFE' | 'MUSEUM' | 'LANDMARK' | 'WINERY';

export interface PlacePhoto {
  url: string;
  altText: string | null;
}

export interface OpeningHours {
  // 1 = segunda-feira ... 7 = domingo
  weekday: number;
  // HH:MM
  opensAt: string;
  closesAt: string;
  closesNextDay: boolean;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface Place {
  id: string;
  name: string;
  categories: PlaceCategory[];
  neighborhood: string | null;
  photo: PlacePhoto | null;
  // Lista vazia significa horário desconhecido, não local fechado.
  openingHours: OpeningHours[];
  openingHoursEstimated?: boolean;
  category?: string | null;
  // Campos usados na tela de detalhes (RF-08); a lista de cards não depende deles.
  description?: string | null;
  coordinates?: Coordinates | null;
  address?: string | null;
  estimatedDurationMinutes?: number | null;
  // Texto livre enquanto o formato de custos não é definido com o back-end.
  cost?: string | null;
  // De onde vieram as informações do local (ex.: OpenStreetMap).
  source?: string | null;
}

export type PlacesPage = ApiPage<Place>;

export type PlaceDetail = Omit<Place, 'id'> & { id: string | null };

export interface PlaceDetailResponse {
  placeId: string | null;
  source: string;
  externalId: string | null;
  name: string;
  category: string | null;
  placeType: string | null;
  description: string | null;
  address: string | null;
  neighborhood: string | null;
  region: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
  openingHours: Omit<OpeningHours, 'closesNextDay'>[];
  openingHoursEstimated: boolean;
  estimatedDurationMinutes: number | null;
  priceLevel: number | null;
  photoUrl: string | null;
}

// DTO de GET /trips/{id}/places. Dados extras dos mocks pertencem a Place.
export interface PlaceResponse {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  region: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
}
