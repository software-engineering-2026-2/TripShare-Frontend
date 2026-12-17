import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import type {
  SaveTripDaysInput,
  ScheduledActivity,
} from '../../../resources/api/days/contract';
import { getAuthSession } from '../../../resources/auth/session';
import { ApiError } from '../../../resources/client/http';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import { render } from '../../../test/render';
import TripSchedule from '../components/TripSchedule';

vi.mock('../../../resources/client/tripshare', () => ({
  requestAuthenticated: vi.fn(),
}));

const request = vi.mocked(requestAuthenticated);
const museum: ScheduledActivity = {
  id: 'museum',
  name: 'Museu',
  description: null,
  latitude: -8.055,
  longitude: -34.881,
  startsAt: '09:00:00',
  endsAt: '2030-01-13T10:00:00',
  durationMinutes: 60,
  position: 3,
  locationPending: false,
  estimatePending: false,
  timeConstraint: 'FREE',
};
const grandma: ScheduledActivity = {
  ...museum,
  id: 'grandma',
  name: 'Casa da vó',
  description: 'Levar o bolo',
  latitude: null,
  longitude: null,
  startsAt: '14:00:00',
  endsAt: '2030-01-13T15:00:00',
  position: 7,
  locationPending: true,
};
let activities: ScheduledActivity[];
let revision: number;
/** Falhas do PUT, na ordem em que acontecem. */
let failures: ApiError[];

const saves = () =>
  request.mock.calls
    .filter(([, { method }]) => method === 'PUT')
    .map(([, { body }]) => body as unknown as SaveTripDaysInput);

beforeEach(() => {
  activities = [museum, grandma];
  revision = 4;
  failures = [];
  request.mockReset();
  request.mockImplementation(async (path, options) => {
    const day = {
      id: 'day',
      date: '2030-01-13',
      departureTime: '08:00:00',
      returnTime: '20:00:00',
    };
    if (path === '/trips/trip/days') {
      if (options.method === 'PUT') {
        const failure = failures.shift();
        if (failure) throw failure;
        const [saved] = (options.body as unknown as SaveTripDaysInput).days;
        activities = activities.map((activity) => ({
          ...activity,
          description:
            saved.activities.find((edit) => edit.activityId === activity.id)
              ?.description ?? activity.description,
        }));
        revision++;
        return { revision, days: [] };
      }
      return { revision, days: [{ ...day, activityCount: activities.length }] };
    }
    if (path === '/trips/trip/days/day')
      return { revision, day: { ...day, activities, warnings: [] } };
    if (path === '/trips/trip/cart-items')
      return { unallocatedCount: 0, global: [], days: [] };
    return { content: [], last: true, totalElements: 0, totalPages: 0 };
  });
});
afterEach(cleanup);

async function renderSchedule(search = '') {
  render(
    <SessionContext.Provider
      value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
    >
      <MemoryRouter initialEntries={[`/minhas-viagens/trip${search}`]}>
        <TripSchedule tripId="trip" destination={null} />
      </MemoryRouter>
    </SessionContext.Provider>,
  );
  await screen.findByRole('group', { name: 'Modo de visualização' });
  return userEvent.setup();
}

describe('observação da visita', () => {
  it('só oferece a observação depois de clicar no lugar e salva apenas ela', async () => {
    const user = await renderSchedule();
    expect(
      screen.queryByRole('button', { name: /observação/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Museu' }));
    await user.click(
      screen.getByRole('button', { name: 'Adicionar observação' }),
    );
    await user.type(screen.getByLabelText('Museu'), '  Comprar ingresso ');
    await user.click(screen.getByRole('button', { name: 'Salvar observação' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(saves()).toEqual([
      {
        revision: 4,
        days: [
          {
            dayId: 'day',
            departureTime: '08:00:00',
            returnTime: '20:00:00',
            activities: [
              {
                activityId: 'museum',
                startsAt: '09:00:00',
                position: 0,
                description: 'Comprar ingresso',
              },
              { activityId: 'grandma', startsAt: '14:00:00', position: 1 },
            ],
          },
        ],
      },
    ]);
    const card = screen
      .getByRole('heading', { name: 'Museu' })
      .closest('article')!;
    expect(within(card).getByText('Comprar ingresso')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Editar observação' }),
    ).toBeVisible();
  });

  it('abre no próprio card quando a visita não tem localização e permite remover', async () => {
    const user = await renderSchedule();
    await user.click(screen.getByRole('button', { name: 'Casa da vó' }));
    const card = screen
      .getByRole('heading', { name: 'Casa da vó' })
      .closest('article')!;
    await user.click(
      within(card).getByRole('button', { name: 'Editar observação' }),
    );
    const field = screen.getByLabelText('Casa da vó');
    expect(field).toHaveValue('Levar o bolo');
    await user.clear(field);
    await user.click(
      screen.getByRole('button', { name: 'Remover observação' }),
    );

    await waitFor(() =>
      expect(screen.queryByText('Levar o bolo')).not.toBeInTheDocument(),
    );
    expect(saves()[0].days[0].activities[1].description).toBe('');
  });

  it('confirma sozinho os avisos que o dia já tinha', async () => {
    failures = [
      new ApiError(409, {
        revision: 4,
        confirmation: 'token',
        warnings: [{ code: 'OVERLAP', dayId: 'day', positions: [0, 1] }],
      }),
    ];
    const user = await renderSchedule('?modo=mapa');
    await user.click(screen.getByRole('button', { name: '1. Museu · Manhã' }));
    await user.click(
      screen.getByRole('button', { name: 'Adicionar observação' }),
    );
    await user.type(screen.getByLabelText('Museu'), 'Chegar cedo');
    await user.click(screen.getByRole('button', { name: 'Salvar observação' }));

    expect(await screen.findByText('Chegar cedo')).toBeVisible();
    expect(saves().map(({ confirmation }) => confirmation)).toEqual([
      undefined,
      'token',
    ]);
  });

  it('usa a revisão atual do dia, não a que estava na tela', async () => {
    const user = await renderSchedule();
    await user.click(screen.getByRole('button', { name: 'Museu' }));
    await user.click(
      screen.getByRole('button', { name: 'Adicionar observação' }),
    );
    await user.type(screen.getByLabelText('Museu'), 'Nota');
    revision = 9;
    activities = [{ ...museum, startsAt: '11:00:00' }, grandma];
    await user.click(screen.getByRole('button', { name: 'Salvar observação' }));

    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0].revision).toBe(9);
    expect(saves()[0].days[0].activities[0].startsAt).toBe('11:00:00');
  });

  it('mantém o texto quando falha e pergunta antes de descartar', async () => {
    failures = [new ApiError(503, null)];
    const user = await renderSchedule();
    await user.click(screen.getByRole('button', { name: 'Museu' }));
    await user.click(
      screen.getByRole('button', { name: 'Adicionar observação' }),
    );
    await user.type(screen.getByLabelText('Museu'), 'Nota');
    await user.click(screen.getByRole('button', { name: 'Salvar observação' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível salvar a observação.',
    );
    expect(screen.getByLabelText('Museu')).toHaveValue('Nota');

    fireEvent(
      screen.getByRole('dialog'),
      new Event('cancel', { cancelable: true }),
    );
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
