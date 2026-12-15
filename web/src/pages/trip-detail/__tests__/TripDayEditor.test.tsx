import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import type {
  ScheduledActivity,
  TripDayResponse,
  TripDaySummary,
} from '../../../resources/api/days/contract';
import { getAuthSession } from '../../../resources/auth/session';
import { ApiError } from '../../../resources/client/http';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import TripDayEditor from '../components/TripDayEditor';

vi.mock('../../../resources/client/tripshare', () => ({
  requestAuthenticated: vi.fn(),
}));

const request = vi.mocked(requestAuthenticated);
const tripId = 'trip';
const days: TripDaySummary[] = [
  {
    id: 'one',
    date: '2027-01-10',
    departureTime: '08:00',
    returnTime: '18:00',
    activityCount: 1,
  },
  {
    id: 'two',
    date: '2027-01-11',
    departureTime: '09:00',
    returnTime: '18:00',
    activityCount: 1,
  },
];

function activity(id: string, name: string): ScheduledActivity {
  return {
    id,
    name,
    startsAt: '10:00',
    endsAt: '2027-01-10T11:30',
    durationMinutes: 90,
    position: 0,
    locationPending: true,
    estimatePending: false,
    timeConstraint: 'FREE',
  };
}

function day(
  summary: TripDaySummary,
  scheduled: ScheduledActivity,
  revision = 4,
): TripDayResponse {
  return {
    revision,
    day: { ...summary, activities: [scheduled], warnings: [] },
  };
}

const source = day(days[0], activity('museum', 'Museu'));
const park = activity('park', 'Parque');
const cart = { unallocatedCount: 0, global: [], days: [] };
const schedulePath = `/trips/${tripId}/days`;
const destinationPath = `${schedulePath}/two`;

function renderEditor() {
  const onClose = vi.fn();
  const onRefresh = vi.fn().mockResolvedValue(undefined);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <SessionContext.Provider
        value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
      >
        <TripDayEditor
          tripId={tripId}
          source={source}
          days={days}
          onClose={onClose}
          onRefresh={onRefresh}
        />
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
  return { onClose, onRefresh };
}

beforeEach(() => request.mockReset());
afterEach(cleanup);

it('move uma atividade preservando o dia de destino e confirma o mesmo comando de revisão', async () => {
  const user = userEvent.setup();
  request.mockImplementation(async (path, options) => {
    if (path === destinationPath) return day(days[1], park);
    if (
      path === schedulePath &&
      options.method === 'PUT' &&
      !(options.body && 'confirmation' in options.body)
    ) {
      throw new ApiError(409, {
        revision: 4,
        confirmation: 'token-avisos',
        warnings: [{ code: 'OVERLAP', dayId: 'two', positions: [0, 1] }],
      });
    }
    return path === schedulePath ? { revision: 5, days: [] } : cart;
  });

  const { onClose, onRefresh } = renderEditor();
  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Dia da atividade' }),
    'two',
  );
  await user.click(screen.getByRole('button', { name: 'Salvar roteiro' }));
  const confirm = await screen.findByRole('button', {
    name: 'Confirmar avisos e salvar',
  });
  expect(screen.getByText(/Horários de atividades sobrepostos/)).toBeVisible();
  expect(onClose).not.toHaveBeenCalled();

  await user.click(confirm);
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(onRefresh).toHaveBeenCalledOnce();
  const body = {
    revision: 4,
    days: [
      {
        dayId: 'one',
        departureTime: '08:00',
        returnTime: '18:00',
        activities: [],
      },
      {
        dayId: 'two',
        departureTime: '09:00',
        returnTime: '18:00',
        activities: [
          { activityId: 'park', startsAt: '10:00', position: 0 },
          { activityId: 'museum', startsAt: '10:00', position: 1 },
        ],
      },
    ],
  };
  expect(request.mock.calls.filter(([path]) => path === schedulePath)).toEqual([
    [schedulePath, { method: 'PUT', body }],
    [
      schedulePath,
      { method: 'PUT', body: { ...body, confirmation: 'token-avisos' } },
    ],
  ]);
  expect(
    request.mock.calls.filter(([path]) => path === destinationPath),
  ).toHaveLength(1);
});

it('pede uma nova consulta ao detectar uma revisão mais recente durante a movimentação', async () => {
  const user = userEvent.setup();
  request.mockImplementation(async (path) =>
    path === destinationPath ? day(days[1], park, 5) : cart,
  );
  const { onClose, onRefresh } = renderEditor();

  await user.selectOptions(
    screen.getByRole('combobox', { name: 'Dia da atividade' }),
    'two',
  );
  await user.click(screen.getByRole('button', { name: 'Salvar roteiro' }));
  const reload = await screen.findByRole('button', {
    name: 'Recarregar roteiro',
  });
  expect(request).not.toHaveBeenCalledWith(
    schedulePath,
    expect.objectContaining({ method: 'PUT' }),
  );

  await user.click(reload);
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(onRefresh).toHaveBeenCalledOnce();
});
