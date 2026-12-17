import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../../resources/client/http';
import {
  generateTrip,
  generateTripDay,
} from '../../../resources/api/days/services';
import type { TripDay } from '../../../resources/api/days/contract';
import { render } from '../../../test/render';
import GenerateItineraryDialog from '../components/GenerateItineraryDialog';

const refresh = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('../../../resources/api/trip-discovery/queries', () => ({
  useRefreshTripDiscovery: () => refresh,
}));
vi.mock('../../../resources/api/days/services', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../../resources/api/days/services')
  >()),
  generateTrip: vi.fn(),
  generateTripDay: vi.fn(),
}));

const day: TripDay = {
  id: 'day',
  date: '2027-01-10',
  departureTime: '08:00',
  returnTime: '18:00',
  warnings: [],
  activities: [],
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it('confirma a substituição do dia e atualiza as consultas após o sucesso', async () => {
  const user = userEvent.setup();
  vi.mocked(generateTripDay)
    .mockRejectedValueOnce(
      new ApiError(409, { revision: 3, dates: [day.date] }),
    )
    .mockResolvedValueOnce({
      revision: 4,
      days: [day],
      totals: [
        {
          dayId: day.id,
          visitMinutes: 30,
          travelMinutes: 0,
          pendingEstimates: 0,
        },
      ],
      alerts: [{ code: 'NOT_SCHEDULED', dayId: day.id, itemName: 'Museu' }],
    });
  render(
    <GenerateItineraryDialog
      tripId="trip"
      revision={3}
      day={day}
      onClose={vi.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Gerar roteiro' }));
  expect(generateTripDay).toHaveBeenNthCalledWith(1, 'trip', 'day', {
    revision: 3,
    confirmReplacement: false,
  });
  expect(await screen.findByText('10/01/2027')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Substituir roteiros' }));
  expect(generateTripDay).toHaveBeenNthCalledWith(2, 'trip', 'day', {
    revision: 3,
    confirmReplacement: true,
  });
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Geração concluída',
  );
  expect(screen.getByText(/Museu.*ficou no carrinho/)).toBeVisible();
  expect(refresh).toHaveBeenCalledWith('schedule');
});

it('recarrega após conflito de revisão em vez de confirmar outra versão', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  vi.mocked(generateTrip).mockRejectedValueOnce(
    new ApiError(409, { revision: 4 }),
  );
  render(
    <GenerateItineraryDialog
      tripId="trip"
      revision={3}
      day={null}
      onClose={onClose}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Gerar roteiro' }));
  await user.click(
    await screen.findByRole('button', { name: 'Recarregar roteiro' }),
  );
  expect(refresh).toHaveBeenCalledWith('schedule');
  expect(onClose).toHaveBeenCalled();
  expect(generateTrip).toHaveBeenCalledTimes(1);
});

it('permite tentar novamente após falha transitória e exibe falta de permissão', async () => {
  const user = userEvent.setup();
  vi.mocked(generateTrip)
    .mockRejectedValueOnce(new ApiError(503, null))
    .mockRejectedValueOnce(new ApiError(403, null));
  render(
    <GenerateItineraryDialog
      tripId="trip"
      revision={3}
      day={null}
      onClose={vi.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Gerar roteiro' }));
  const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
  await user.click(retry);
  expect(
    await screen.findByText('Você não tem permissão para gerar este roteiro.'),
  ).toBeVisible();
  expect(retry).toBeDisabled();
  expect(refresh).not.toHaveBeenCalled();
});

it('orienta o preenchimento do carrinho quando não há itens para gerar', async () => {
  const user = userEvent.setup();
  vi.mocked(generateTrip).mockRejectedValueOnce(
    new ApiError(400, { message: 'No cart items to generate' }),
  );
  render(
    <GenerateItineraryDialog
      tripId="trip"
      revision={3}
      day={null}
      onClose={vi.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Gerar roteiro' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Adicione itens ao carrinho',
  );
  expect(refresh).not.toHaveBeenCalled();
});
