import type { ItineraryConflict } from './periodConflicts';
import { getTripDays } from './tripValidation';
import { ApiError } from '../../client/http';
import type {
  CreateTripInput,
  Trip,
  TripActivities,
  TripActivity,
  ItineraryImpact,
  TripDeletionPreview,
  TripsPage,
  UpdateTripInput,
} from './contract';

const trips: Trip[] = [
  {
    id: '1',
    name: 'Férias de verão',
    origin: 'Campina Grande',
    startDate: '2027-01-10',
    endDate: '2027-01-20',
    durationDays: 11,
    destination: null,
  },
  {
    id: '2',
    name: 'Mochilão na Europa',
    origin: null,
    startDate: '2027-07-01',
    endDate: '2027-07-15',
    durationDays: 15,
    destination: null,
  },
];

// As posições batem com o desenho do Rio em RioMapBase.tsx, por isso só a viagem "1" (Rio) tem lugares.
const lodging = {
  name: 'Hospedagem · Copacabana',
  mapPosition: { x: 655, y: 470 },
};

function activity(
  dayNumber: number,
  name: string,
  location: string,
  durationMinutes: number,
  x: number,
  y: number,
  startsAt: string | null = null,
): TripActivity {
  return {
    id: `${dayNumber}-${name}`,
    dayNumber,
    name,
    location,
    durationMinutes,
    startsAt,
    mapPosition: { x, y },
  };
}

const plannedActivitiesByTrip: Record<string, TripActivity[]> = {
  '1': [
    activity(1, 'Café da manhã na Confeitaria Colombo', 'Centro', 60, 560, 150),
    activity(1, 'Museu do Amanhã', 'Praça Mauá', 105, 610, 95),
    activity(1, 'Escadaria Selarón', 'Lapa', 45, 535, 205),
    activity(1, 'Almoço no Aprazível', 'Santa Teresa', 90, 480, 215, '13:00'),
    activity(1, 'Cristo Redentor', 'Corcovado', 90, 410, 305),
    activity(1, 'Pôr do sol no Arpoador', 'Arpoador', 60, 580, 565, '17:15'),
    activity(1, 'Jantar no Leblon', 'Leblon', 90, 360, 580, '20:00'),
    activity(1, 'Samba na Pedra do Sal', 'Saúde', 90, 590, 130, '00:15'),
    activity(2, 'Bondinho do Pão de Açúcar', 'Urca', 90, 780, 330),
    activity(2, 'Jardim Botânico', 'Jardim Botânico', 90, 315, 425),
    activity(2, 'Parque Lage', 'Jardim Botânico', 60, 355, 395),
    activity(2, 'Instituto Moreira Salles', 'Gávea', 75, 275, 470),
    activity(2, 'Praia de Ipanema', 'Ipanema', 120, 480, 575),
    activity(3, 'Museu de Arte do Rio (MAR)', 'Praça Mauá', 90, 575, 105),
    activity(3, 'Circo Voador', 'Lapa', 120, 545, 235, '21:00'),
  ],
};

// Itinerários (paradas) de cada viagem; usados na prévia de exclusão e nos conflitos de período.
const itinerariesByTrip: Record<string, ItineraryImpact[]> = {
  '1': [
    {
      id: '1',
      name: 'Centro histórico',
      startDate: '2027-01-10',
      endDate: '2027-01-12',
      dayCount: 3,
      activityCount: 8,
    },
    {
      id: '2',
      name: 'Praias',
      startDate: '2027-01-13',
      endDate: '2027-01-17',
      dayCount: 5,
      activityCount: 7,
    },
    {
      id: '3',
      name: 'Trilhas',
      startDate: '2027-01-18',
      endDate: '2027-01-20',
      dayCount: 3,
      activityCount: 0,
    },
  ],
};

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Mesmo 404 que o back devolve para TripException.TRIP_NOT_FOUND.
function tripNotFound() {
  return new ApiError(404, { status: 404, message: 'Trip not found' });
}

export async function mockGetTrips(
  page: number,
  size: number,
): Promise<TripsPage> {
  await wait(500);
  const totalPages = Math.ceil(trips.length / size);
  return {
    content: trips.slice(page * size, (page + 1) * size),
    page,
    size,
    totalElements: trips.length,
    totalPages,
    last: page + 1 >= totalPages,
  };
}

export async function mockGetTrip(id: string): Promise<Trip> {
  await wait(300);
  const trip = trips.find((item) => item.id === id);

  if (!trip) {
    throw tripNotFound();
  }

  return trip;
}

export async function mockGetTripActivities(
  tripId: string,
): Promise<TripActivities> {
  await wait(300);
  return { lodging, activities: plannedActivitiesByTrip[tripId] ?? [] };
}

// Mesmo tratamento do back-end: texto salvo com trim() e origem vazia como null.
function normalizeOrigin(origin: string | null | undefined): string | null {
  return origin?.trim() || null;
}

function invalidPeriod() {
  return new ApiError(400, {
    status: 400,
    message: 'End date cannot be before start date',
  });
}

export async function mockCreateTrip(input: CreateTripInput): Promise<Trip> {
  await wait(500);
  if (input.endDate < input.startDate) throw invalidPeriod();
  const trip: Trip = {
    id: String(Date.now()),
    name: input.name.trim(),
    origin: normalizeOrigin(input.origin),
    startDate: input.startDate,
    endDate: input.endDate,
    durationDays: getTripDays(input.startDate, input.endDate),
    destination: null,
  };
  trips.push(trip);
  return trip;
}

export async function mockUpdateTrip(
  id: string,
  input: UpdateTripInput,
): Promise<Trip> {
  await wait(500);
  const index = trips.findIndex((trip) => trip.id === id);
  if (index === -1) throw tripNotFound();

  const current = trips[index];
  const startDate = input.startDate ?? current.startDate;
  const endDate = input.endDate ?? current.endDate;
  if (endDate < startDate) throw invalidPeriod();

  // Igual a TripService.updateTrip: nada é movido; itinerários fora do período bloqueiam a edição.
  const conflicts: ItineraryConflict[] = (itinerariesByTrip[id] ?? [])
    .filter(
      (itinerary) =>
        itinerary.startDate < startDate || itinerary.endDate > endDate,
    )
    .map(({ id: itineraryId, name, startDate: start, endDate: end }) => ({
      id: itineraryId,
      name,
      startDate: start,
      endDate: end,
    }));

  if (conflicts.length > 0) {
    throw new ApiError(409, {
      status: 409,
      message:
        'Cannot change trip period: itineraries fall outside the new period',
      conflicts,
    });
  }

  trips[index] = {
    id,
    name: input.name?.trim() ?? current.name,
    origin:
      input.origin == null ? current.origin : normalizeOrigin(input.origin),
    startDate,
    endDate,
    durationDays: getTripDays(startDate, endDate),
    destination: current.destination,
  };
  return trips[index];
}

export async function mockGetTripDeletionPreview(
  id: string,
  page: number,
  size: number,
): Promise<TripDeletionPreview> {
  await wait(300);
  if (!trips.some((trip) => trip.id === id)) throw tripNotFound();

  const itineraries = itinerariesByTrip[id] ?? [];
  const effectiveSize = Math.min(size, 100);
  const totalPages = Math.ceil(itineraries.length / effectiveSize);
  return {
    content: itineraries.slice(
      page * effectiveSize,
      (page + 1) * effectiveSize,
    ),
    page,
    size: effectiveSize,
    totalElements: itineraries.length,
    totalPages,
    last: page + 1 >= totalPages,
  };
}

export async function mockDeleteTrip(id: string): Promise<void> {
  await wait(500);
  const index = trips.findIndex((trip) => trip.id === id);

  if (index === -1) {
    throw tripNotFound();
  }

  trips.splice(index, 1);
  delete itinerariesByTrip[id];
  delete plannedActivitiesByTrip[id];
}
