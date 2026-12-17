// Contratos em TripShare-Backend/docs/api e docs/openapi.yaml.
const trips = '/trips';
const trip = (id: string) => `${trips}/${encodeURIComponent(id)}`;
const destinations = '/destinations';
const cartItems = (id: string) => `${trip(id)}/cart-items`;
const cartItem = (id: string, itemId: string) =>
  `${cartItems(id)}/${encodeURIComponent(itemId)}`;
const days = (id: string) => `${trip(id)}/days`;
const day = (id: string, dayId: string) =>
  `${days(id)}/${encodeURIComponent(dayId)}`;
const itineraries = (id: string) => `${trip(id)}/itineraries`;

export const apiRoutes = {
  auth: {
    register: '/auth/register',
    login: '/auth/login',
  },
  users: {
    profile: (id: string) => `/users/${encodeURIComponent(id)}`,
    me: '/users/me',
  },
  destinations: {
    search: destinations,
    create: destinations,
  },
  places: {
    detail: (placeId: string) => `/places/${encodeURIComponent(placeId)}`,
    external: (source: string, externalId: string) =>
      `/places/external/${encodeURIComponent(source)}/${encodeURIComponent(externalId)}`,
  },
  trips: {
    list: trips,
    detail: trip,
    create: trips,
    update: trip,
    delete: trip,
    deletePreview: (id: string) => `${trip(id)}/delete-preview`,
    places: (id: string) => `${trip(id)}/places`,
    explore: (id: string) => `${trip(id)}/explore`,
    cartItems,
    cartItem,
    cartItemTimeConstraint: (id: string, itemId: string) =>
      `${cartItem(id, itemId)}/time-constraint`,
    days,
    day,
    generate: (id: string) => `${trip(id)}/generate`,
    generateDay: (id: string, dayId: string) => `${day(id, dayId)}/generate`,
    dayActivities: (id: string, dayId: string) =>
      `${day(id, dayId)}/activities`,
    itineraries,
    itinerary: (id: string, itineraryId: string) =>
      `${itineraries(id)}/${encodeURIComponent(itineraryId)}`,
  },
} as const;
