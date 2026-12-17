import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExploreCard } from '../../../../resources/api/trip-discovery/contract';
import { getExternalPlace } from '../../../../resources/api/places/services';
import { ApiError } from '../../../../resources/client/http';
import ExplorePanel from '../ExplorePanel';

vi.mock('../../../../providers/session', () => ({
  useSession: () => ({ uid: 'user-1' }),
}));
vi.mock('../../../../resources/api/itineraries/queries', () => ({
  useTripItineraries: () => ({}),
}));
vi.mock('../../../../resources/api/trip-discovery/queries', () => ({
  useTripExplore: () => ({ data: cards }),
}));
vi.mock('../../../../resources/api/places/services', () => ({
  getExternalPlace: vi.fn(),
}));

const cards: ExploreCard[] = [
  {
    source: 'FOURSQUARE',
    externalId: 'museum',
    name: 'Museu do Amanhã',
    categories: [{ id: 'museum', name: 'Museu' }],
    openingHours: [],
    openingHoursEstimated: false,
    alreadyAdded: false,
  },
  {
    source: 'FOURSQUARE',
    externalId: 'park',
    name: 'Parque Lage',
    categories: [],
    openingHours: [],
    openingHoursEstimated: false,
    alreadyAdded: true,
  },
];
const getExternalPlaceMock = vi.mocked(getExternalPlace);

function renderExplore() {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  render(
    <QueryClientProvider client={client}>
      <ExplorePanel tripId="trip-1" onAdd={onAdd} />
    </QueryClientProvider>,
  );
  return { user, onAdd };
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Explorar atrações', () => {
  it('filtra por texto sem acentos e consulta detalhes só ao abrir o card', async () => {
    getExternalPlaceMock.mockResolvedValue({
      id: null,
      name: cards[0].name,
      description: 'Museu dedicado às ciências.',
      categories: ['MUSEUM'],
      neighborhood: 'Centro',
      openingHours: [],
      photo: null,
    });
    const { user, onAdd } = renderExplore();

    await user.type(screen.getByRole('searchbox', { name: 'Buscar atrações' }), 'amanha');
    await waitFor(() => expect(screen.queryByText('Parque Lage')).not.toBeInTheDocument());
    expect(getExternalPlaceMock).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText('Ver detalhes de Museu do Amanhã'));
    expect(await screen.findByText('Museu dedicado às ciências.')).toBeInTheDocument();
    expect(getExternalPlaceMock).toHaveBeenCalledWith('FOURSQUARE', 'museum', expect.any(AbortSignal));

    await user.click(screen.getByRole('button', { name: 'Adicionar Museu do Amanhã' }));
    expect(onAdd).toHaveBeenCalledWith(cards[0]);
  });

  it('permite recuperar os detalhes de uma falha no provedor', async () => {
    getExternalPlaceMock.mockRejectedValue(new ApiError(503, null));
    const { user } = renderExplore();

    await user.click(screen.getByLabelText('Ver detalhes de Parque Lage'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os detalhes deste local.');

    getExternalPlaceMock.mockRejectedValue(new ApiError(404, { message: 'Place not found' }));
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Local indisponível.')).toBeInTheDocument();
  });
});
