import type { ApiPage } from '../../client/http';

// Contrato v2.0: a viagem tem nome, origem e período obrigatório; as paradas são itinerários.
export interface Trip {
  id: string;
  name: string;
  origin: string | null;
  startDate: string;
  endDate: string;
  durationDays: number;
}

export interface CreateTripInput {
  name: string;
  origin?: string | null;
  startDate: string;
  endDate: string;
}

// Campos ausentes ou null preservam o valor atual; origin vazio remove a origem.
export type UpdateTripInput = Partial<{
  name: string | null;
  origin: string | null;
  startDate: string | null;
  endDate: string | null;
}>;

// Itinerário (parada) removido junto com a viagem.
export interface ItineraryImpact {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  dayCount: number;
  activityCount: number;
}

export type TripDeletionPreview = ApiPage<ItineraryImpact>;

// Coordenadas do mapa ilustrativo do modo de demonstração.
export interface MapPosition {
  x: number;
  y: number;
}

export interface TripActivity {
  id: string;
  dayNumber: number;
  name: string;
  location: string;
  durationMinutes: number;
  startsAt: string | null;
  mapPosition: MapPosition;
}

export interface TripActivities {
  lodging: { name: string; mapPosition: MapPosition };
  activities: TripActivity[];
}

export interface TripResponse {
  id: string;
  userId: string;
  name: string;
  origin: string | null;
  startDate: string;
  endDate: string;
  durationDays: number;
  createdAt: string;
  updatedAt: string;
}
