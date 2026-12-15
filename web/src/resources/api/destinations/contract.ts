export interface Destination {
  id: string;
  name: string;
  municipality: string | null;
  region: string | null;
  countryCode: string;
}

export interface DestinationOption extends Omit<Destination, 'id'> {
  id: string | null;
  source: string;
  externalId: string | null;
  country: string;
  latitude: number;
  longitude: number;
}

export interface DestinationSearch {
  query: string;
  country?: string;
  more?: boolean;
}

export type CreateDestinationInput =
  | { source: 'GEONAMES'; externalId: string }
  | {
      name: string;
      municipality?: string;
      region?: string;
      countryCode: string;
      latitude: number;
      longitude: number;
    };
