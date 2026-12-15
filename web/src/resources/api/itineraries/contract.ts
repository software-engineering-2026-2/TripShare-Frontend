import type { ApiPage } from '../../client/http';

export interface TripItinerary {
  id: string;
  tripId: string;
  name: string;
  description: string | null;
  destinationId: string | null;
  startDate: string;
  endDate: string;
}

export type TripItineraryPage = ApiPage<TripItinerary>;

export interface CreateTripItineraryInput {
  name: string;
  description?: string | null;
  destinationId?: string | null;
  startDate: string;
  endDate: string;
}

export type UpdateTripItineraryInput = Partial<{
  [Field in keyof CreateTripItineraryInput]:
    CreateTripItineraryInput[Field] | null;
}>;
