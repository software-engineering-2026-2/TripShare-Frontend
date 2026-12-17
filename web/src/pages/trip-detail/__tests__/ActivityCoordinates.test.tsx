import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import type {
  ScheduledActivity,
  TripDayResponse,
} from '../../../resources/api/days/contract';
import { getAuthSession } from '../../../resources/auth/session';
import { buildDaySave, fromActivity } from '../components/dayDraft';
import TripDayEditor from '../components/TripDayEditor';

vi.mock('../../../resources/client/tripshare', () => ({
  requestAuthenticated: vi.fn().mockResolvedValue({
    unallocatedCount: 0,
    global: [],
    days: [],
  }),
}));

afterEach(cleanup);

const base: ScheduledActivity = {
  id: 'times-square',
  placeId: 'place-1',
  name: 'Times Square',
  latitude: 40.758,
  longitude: -73.9855,
  startsAt: '10:00',
  endsAt: '2027-01-10T11:00',
  durationMinutes: 60,
  position: 0,
  locationPending: false,
  estimatePending: false,
  timeConstraint: 'FREE',
};
const grandma: ScheduledActivity = {
  ...base,
  id: 'grandma',
  placeId: null,
  name: 'Casa da minha vó',
  latitude: -7.23,
  longitude: -35.88,
  startsAt: '14:00',
  endsAt: '2027-01-10T15:00',
  position: 1,
};
const source: TripDayResponse = {
  revision: 2,
  day: {
    id: 'day',
    date: '2027-01-10',
    departureTime: '08:00',
    returnTime: '20:00',
    activities: [base, grandma],
    warnings: [],
  },
};

function renderEditor() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <SessionContext.Provider
        value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
      >
        <TripDayEditor
          tripId="trip"
          source={source}
          days={[{ ...source.day, activityCount: 2 }]}
          onClose={vi.fn()}
          onRefresh={vi.fn().mockResolvedValue(undefined)}
        />
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
}

describe('coordenadas das atividades', () => {
  it('só permite alterar latitude e longitude de lugares criados pelo usuário', async () => {
    const user = userEvent.setup();
    renderEditor();

    await user.click(
      screen.getByRole('button', { name: 'Editar Times Square' }),
    );
    const catalog = within(screen.getByRole('group', { name: 'Times Square' }));
    expect(catalog.queryByLabelText(/Latitude/)).not.toBeInTheDocument();
    expect(catalog.queryByLabelText(/Longitude/)).not.toBeInTheDocument();
    expect(catalog.queryByDisplayValue('40.758')).not.toBeInTheDocument();
    expect(
      catalog.getByText(
        'A localização vem do catálogo de lugares e não pode ser alterada.',
      ),
    ).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: 'Editar Casa da minha vó' }),
    );
    const own = within(screen.getByRole('group', { name: 'Casa da minha vó' }));
    expect(own.getByLabelText(/Latitude/)).toHaveValue(-7.23);
    expect(own.getByLabelText(/Longitude/)).toHaveValue(-35.88);

    await user.click(
      screen.getByRole('button', { name: /Nova visita manual/ }),
    );
    expect(
      within(
        screen.getByRole('group', { name: 'Nova visita 3' }),
      ).getByLabelText(/Latitude/),
    ).toBeVisible();
  });

  it('nunca envia coordenadas de um lugar do catálogo', () => {
    const catalog = {
      ...fromActivity(base, 'day'),
      latitude: '1',
      longitude: '2',
    };
    const own = { ...fromActivity(grandma, 'day'), latitude: '-7.3' };
    const input = buildDaySave(
      source,
      { departureTime: '08:00', returnTime: '20:00' },
      [catalog, own],
      [],
      [],
    );

    const [catalogEdit, ownEdit] = input.days[0].activities;
    expect(catalogEdit).not.toHaveProperty('latitude');
    expect(catalogEdit).not.toHaveProperty('longitude');
    expect(ownEdit).toMatchObject({ latitude: -7.3, longitude: -35.88 });
  });
});
