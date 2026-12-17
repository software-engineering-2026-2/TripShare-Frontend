import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionContext } from '../../../providers/session';
import { getAuthSession } from '../../../resources/auth/session';
import { ApiError } from '../../../resources/client/http';
import { requestAuthenticated } from '../../../resources/client/tripshare';
import type { TripCartItem } from '../../../resources/api/trip-discovery/contract';
import { render } from '../../../test/render';
import PlanningCart from '../components/PlanningCart';

vi.mock('../../../resources/client/tripshare', () => ({
  requestAuthenticated: vi.fn(),
}));

const request = vi.mocked(requestAuthenticated);
const trip = '/trips/trip';
const cart = `${trip}/cart-items`;
const itemPath = `${cart}/item`;
const explore = `${trip}/explore`;
const days = `${trip}/days`;
const initialItem: TripCartItem = {
  id: 'item',
  name: 'Parque',
  timeConstraint: 'FREE',
  durationMinutes: 30,
  dayId: null,
};

function renderCart() {
  render(
    <SessionContext.Provider
      value={{ ...getAuthSession(), uid: 'user', status: 'authenticated' }}
    >
      <PlanningCart tripId="trip" />
    </SessionContext.Provider>,
  );
}

function mockCommonRequests(path: string) {
  switch (path) {
    case days:
      return {
        revision: 1,
        days: [
          {
            id: 'day',
            date: '2030-01-13',
            departureTime: null,
            returnTime: null,
            activityCount: 0,
          },
        ],
      };
    case `${trip}/itineraries`:
      return {
        content: [],
        page: 0,
        totalPages: 0,
        size: 20,
        totalElements: 0,
        last: true,
      };
    case explore:
      return [
        {
          source: 'FOURSQUARE',
          externalId: 'museum',
          name: 'Museu',
          categories: [{ id: 'cat1', name: 'Museus' }],
          openingHours: [],
          openingHoursEstimated: false,
          estimatedDurationMinutes: 60,
          alreadyAdded: false,
        },
      ];
    default:
      throw new Error(`Requisição inesperada: ${path}`);
  }
}

beforeEach(() => {
  request.mockReset();
});
afterEach(cleanup);

describe('PlanningCart', () => {
  it('repete a inclusão direta somente após confirmação e atualiza a consulta de dias', async () => {
    request.mockImplementation(async (path, options) => {
      if (path === cart && options.method === 'GET') {
        return { unallocatedCount: 0, global: [], days: [] };
      }
      if (path === cart && options.method === 'POST') {
        if (options.body && 'confirmation' in options.body) {
          return {
            activity: { id: 'activity' },
            revision: 2,
            unallocatedCount: 0,
          };
        }
        throw new ApiError(409, {
          status: 409,
          message: 'Cart item warnings require confirmation',
          revision: 1,
          confirmation: 'opaque',
          warnings: [{ code: 'OVERLAP', dayId: 'day', positions: [0] }],
        });
      }
      return mockCommonRequests(path);
    });

    const user = userEvent.setup();
    renderCart();
    await user.click(
      await screen.findByRole('button', { name: 'Adicionar Museu' }),
    );
    const dialog = within(screen.getByRole('dialog'));
    await user.selectOptions(dialog.getByLabelText('Dia da visita'), 'day');
    fireEvent.change(dialog.getByLabelText('Horário de início (opcional)'), {
      target: { value: '10:30' },
    });
    await user.click(dialog.getByRole('button', { name: 'Adicionar' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'A atividade se sobrepõe a outra atividade do dia.',
    );
    const postCalls = () =>
      request.mock.calls.filter(
        ([path, { method }]) => path === cart && method === 'POST',
      );
    expect(postCalls()).toHaveLength(1);

    await user.click(
      dialog.getByRole('button', { name: 'Confirmar inclusão' }),
    );
    expect(
      await screen.findByText('Atração adicionada ao roteiro.'),
    ).toBeInTheDocument();
    const expectedBody = {
      source: 'FOURSQUARE',
      externalId: 'museum',
      dayId: 'day',
      startsAt: '10:30',
      durationMinutes: 60,
    };
    expect(postCalls().map(([, options]) => options.body)).toEqual([
      expectedBody,
      { ...expectedBody, confirmation: 'opaque' },
    ]);
    expect(request.mock.calls.filter(([path]) => path === days)).toHaveLength(
      2,
    );
  });

  it('atualiza a duração e a restrição e remove o item após confirmação', async () => {
    let item: TripCartItem | undefined = initialItem;
    request.mockImplementation(async (path, options) => {
      if (path === cart) {
        return item
          ? {
              unallocatedCount: 1,
              global: item.dayId ? [] : [item],
              days: item.dayId
                ? [{ dayId: item.dayId, date: '2030-01-13', items: [item] }]
                : [],
            }
          : { unallocatedCount: 0, global: [], days: [] };
      }
      if (path === itemPath && options.method === 'PATCH') {
        item = { ...initialItem, dayId: 'day', durationMinutes: 45 };
        return { cartItem: item, unallocatedCount: 1 };
      }
      if (
        path === `${itemPath}/time-constraint` &&
        options.method === 'PUT' &&
        item
      ) {
        item = {
          ...item,
          timeConstraint: 'WINDOW',
          constraintStart: '14:00',
          constraintEnd: '16:00',
        };
        return { cartItem: item, warnings: ['OUTSIDE_OPENING_HOURS'] };
      }
      if (path === itemPath && options.method === 'DELETE') {
        item = undefined;
        return undefined;
      }
      return mockCommonRequests(path);
    });

    const user = userEvent.setup();
    renderCart();
    await user.click(
      await screen.findByRole('button', { name: 'Editar Parque' }),
    );
    const duration = screen.getByLabelText('Duração da visita (minutos)');
    await user.clear(duration);
    await user.type(duration, '45');
    await user.selectOptions(screen.getByLabelText('Dia da visita'), 'day');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Item atualizado.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '13/01/2030' }),
    ).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith(itemPath, {
      method: 'PATCH',
      body: { dayId: 'day', durationMinutes: 45 },
    });

    await user.click(
      screen.getByRole('button', { name: 'Editar horário de Parque' }),
    );
    await user.selectOptions(
      screen.getByLabelText('Restrição de horário'),
      'WINDOW',
    );
    await user.type(screen.getByLabelText('Início'), '14:00');
    await user.type(screen.getByLabelText('Fim'), '16:00');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(
      await screen.findByText(
        'Restrição salva fora do horário de funcionamento registrado.',
      ),
    ).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith(`${itemPath}/time-constraint`, {
      method: 'PUT',
      body: { type: 'WINDOW', start: '14:00', end: '16:00' },
    });

    await user.click(screen.getByRole('button', { name: 'Remover Parque' }));
    expect(request).not.toHaveBeenCalledWith(itemPath, { method: 'DELETE' });
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Remover do carrinho',
      }),
    );
    expect(
      await screen.findByText('O carrinho está vazio.'),
    ).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith(itemPath, { method: 'DELETE' });
  });
});
