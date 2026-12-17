import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import { getAuthSession } from '../../../resources/auth/session';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import { render } from '../../../test/render';
import SurpriseItineraryDialog from '../components/SurpriseItineraryDialog';

vi.mock('../../../resources/client/tripshare', () => ({
  requestAuthenticated: vi.fn().mockResolvedValue({
    content: [],
    page: 0,
    totalPages: 0,
    size: 20,
    totalElements: 0,
    last: true,
  }),
}));

afterEach(cleanup);

const days = [
  {
    id: 'd1',
    date: '2030-01-14',
    departureTime: '09:00:00',
    returnTime: '18:00:00',
    activityCount: 2,
  },
  {
    id: 'd2',
    date: '2030-01-15',
    departureTime: '09:00:00',
    returnTime: '18:00:00',
    activityCount: 0,
  },
];

function renderDialog() {
  render(
    <SessionContext.Provider
      value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
    >
      <SurpriseItineraryDialog
        tripId="trip"
        tripDestination={{
          id: 'dest',
          name: 'Rio de Janeiro',
          municipality: null,
          region: null,
          countryCode: 'BR',
        }}
        days={days}
        onClose={vi.fn()}
      />
    </SessionContext.Provider>,
  );
}

describe('SurpriseItineraryDialog', () => {
  it('sugere o destino da viagem, avisa sobre dias com atividades e exige um dia', async () => {
    const user = userEvent.setup();
    renderDialog();

    expect(screen.getByRole('combobox', { name: 'Destino' })).toHaveValue(
      'trip',
    );
    expect(
      screen.getByRole('radio', { name: 'Médio · 6 atrações por dia' }),
    ).toBeChecked();
    expect(
      await screen.findByText(/Dia 1 · 14\/01 já tem atividades/),
    ).toBeVisible();

    await user.click(screen.getByRole('checkbox', { name: /Dia 1/ }));
    await user.click(screen.getByRole('checkbox', { name: /Dia 2/ }));
    await user.click(
      screen.getByRole('button', { name: 'Gerar roteiro surpresa' }),
    );

    expect(screen.getByText('Escolha pelo menos um dia.')).toBeVisible();
    expect(requestAuthenticated).not.toHaveBeenCalledWith(
      '/trips/trip/explore',
      expect.anything(),
    );
  });
});
