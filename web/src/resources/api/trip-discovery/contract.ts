import type { ScheduledActivity } from '../days/contract';

export interface ExploreCategory {
  id: string;
  name?: string | null;
}

export interface ExploreCard {
  source: 'FOURSQUARE';
  externalId: string;
  name: string;
  categories: ExploreCategory[];
  placeType?: string | null;
  neighborhood?: string | null;
  photoUrl?: string | null;
  openingHours: { weekday: number; opensAt: string; closesAt: string }[];
  openingHoursDisplay?: string | null;
  openingHoursEstimated: boolean;
  estimatedDurationMinutes?: number | null;
  alreadyAdded: boolean;
}

export interface ExploreFilters {
  itineraryId?: string;
  category?: string;
}

export type TimeConstraint = 'FREE' | 'FIXED_START' | 'WINDOW';

export interface TripCartItem {
  id: string;
  dayId?: string | null;
  placeId?: string | null;
  name: string;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  durationMinutes: number;
  timeConstraint: TimeConstraint;
  constraintStart?: string | null;
  constraintEnd?: string | null;
}

export interface TripCart {
  unallocatedCount: number;
  global: TripCartItem[];
  days: { dayId: string; date: string; items: TripCartItem[] }[];
}

type AddTripCartItemPlace =
  | { placeId: string; source?: never; externalId?: never }
  | { placeId?: never; source: 'FOURSQUARE'; externalId: string };

export type AddTripCartItem = AddTripCartItemPlace & {
  durationMinutes: number;
  dayId?: string;
  startsAt?: string;
  confirmation?: string;
};

export interface TripCartItemUpdated {
  cartItem: TripCartItem;
  unallocatedCount: number;
}

export type TripCartItemAdded =
  | TripCartItemUpdated
  | { activity: ScheduledActivity; revision: number; unallocatedCount: number };

export interface UpdateTripCartItem {
  dayId?: string | null;
  durationMinutes?: number | null;
}

export type UpdateTripCartItemTimeConstraint =
  | { type: 'FREE' }
  | { type: 'FIXED_START'; start: string }
  | { type: 'WINDOW'; start: string; end: string };

export interface TripCartItemTimeConstraintUpdated {
  cartItem: TripCartItem;
  warnings: 'OUTSIDE_OPENING_HOURS'[];
}

export type CartWarningCode =
  'DUPLICATE_PLACE' | 'OUTSIDE_DAY_WINDOW' | 'OVERLAP';

export interface TripCartItemConflict {
  status: 409;
  message: string;
  revision: number;
  confirmation: string;
  warnings: {
    code: CartWarningCode;
    dayId: string | null;
    positions: number[];
  }[];
}
