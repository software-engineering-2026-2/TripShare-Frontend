export type DayWarningCode =
  'OUTSIDE_DAY_WINDOW' | 'OVERLAP' | 'CONSTRAINT_VIOLATED' | 'ESTIMATE_PENDING';

export interface TripDayWarning {
  code: DayWarningCode;
  dayId: string;
  positions: number[];
}

export interface ScheduledActivity {
  id: string;
  placeId?: string | null;
  name: string;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  position: number;
  locationPending: boolean;
  travelMinutes?: number | null;
  estimatePending: boolean;
  timeConstraint: 'FREE' | 'FIXED_START' | 'WINDOW';
  constraintStart?: string | null;
  constraintEnd?: string | null;
}

interface DayWindow {
  id: string;
  date: string;
  departureTime: string;
  returnTime: string;
}

export interface TripDaySummary extends DayWindow {
  activityCount: number;
}

export interface TripDay extends DayWindow {
  activities: ScheduledActivity[];
  warnings: TripDayWarning[];
}

export interface TripDaysResponse {
  revision: number;
  days: TripDaySummary[];
}

export interface TripDayResponse {
  revision: number;
  day: TripDay;
}

export interface SaveTripDaysResponse {
  revision: number;
  days: TripDay[];
}

export interface TripActivityEdit {
  activityId?: string;
  cartItemId?: string;
  placeId?: string;
  name?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  startsAt: string;
  durationMinutes?: number;
  position: number;
}

export interface TripDayEdit {
  dayId: string;
  departureTime: string;
  returnTime: string;
  activities: TripActivityEdit[];
}

export interface SaveTripDaysInput {
  revision: number;
  days: TripDayEdit[];
  returnToCartActivityIds?: string[];
  confirmation?: string;
}

export interface GenerateTripInput {
  revision: number;
  confirmReplacement?: boolean;
}

export interface GenerateTripDayInput extends GenerateTripInput {
  departureTime?: string;
  returnTime?: string;
}

export interface GeneratedItinerary {
  revision: number;
  days: TripDay[];
  totals: {
    dayId: string;
    visitMinutes: number;
    travelMinutes: number;
    pendingEstimates: number;
  }[];
  alerts: {
    code:
      | 'OUTSIDE_DAY_WINDOW'
      | 'CONSTRAINT_VIOLATED'
      | 'ESTIMATE_PENDING'
      | 'NOT_SCHEDULED';
    dayId: string;
    itemName: string;
  }[];
}
