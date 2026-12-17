import { render } from '../../../test/render';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../resources/client/http';
import type { Trip } from '../../../resources/api/trips/contract';
import type { ItineraryConflict } from '../../../resources/api/trips/periodConflicts';
import TripForm from '../components/TripForm';

afterEach(cleanup);

function periodConflictError(conflicts: ItineraryConflict[]) {
  return new ApiError(409, {
    status: 409,
    message:
      'Cannot change trip period: itineraries fall outside the new period',
    conflicts,
  });
}

const porto: ItineraryConflict = {
  id: 'itinerary-2',
  name: 'Porto',
  startDate: '2027-01-17',
  endDate: '2027-01-20',
};

const trip: Trip = {
  id: '1',
  name: 'Férias de verão',
  origin: 'Campina Grande',
  startDate: '2027-01-10',
  endDate: '2027-01-20',
  durationDays: 11,
  destination: null,
};

function renderEditForm(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  render(<TripForm trip={trip} onSubmit={onSubmit} onCancel={vi.fn()} />);
  return { onSubmit };
}

describe('TripForm em modo de edição', () => {
  it('abre preenchido com os dados da viagem', () => {
    renderEditForm();

    expect(screen.getByLabelText('Nome')).toHaveValue('Férias de verão');
    expect(screen.getByLabelText('Origem (opcional)')).toHaveValue(
      'Campina Grande',
    );
    expect(screen.getByLabelText('Data de início')).toHaveValue('2027-01-10');
    expect(screen.getByLabelText('Data de término')).toHaveValue('2027-01-20');
    expect(screen.getByText('Duração: 11 dias')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    ).toBeInTheDocument();
  });

  it('recalcula a duração quando as datas mudam', () => {
    renderEditForm();

    fireEvent.change(screen.getByLabelText('Data de término'), {
      target: { value: '2027-01-12' },
    });
    expect(screen.getByText('Duração: 3 dias')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Data de início'), {
      target: { value: '2027-01-12' },
    });
    expect(screen.getByText('Duração: 1 dia')).toBeInTheDocument();
  });

  it('envia somente os campos alterados', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEditForm();

    const nameInput = screen.getByLabelText('Nome');
    await user.clear(nameInput);
    await user.type(nameInput, '  Carnaval no Rio ');
    fireEvent.change(screen.getByLabelText('Data de término'), {
      target: { value: '2027-01-15' },
    });
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Carnaval no Rio',
      endDate: '2027-01-15',
    });
  });

  it('envia origem vazia para remover a origem atual', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEditForm();

    await user.clear(screen.getByLabelText('Origem (opcional)'));
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(onSubmit).toHaveBeenCalledWith({ origin: '' });
  });

  it('não envia o formulário com nome acima de 120 caracteres', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderEditForm();

    fireEvent.change(screen.getByLabelText('Nome'), {
      target: { value: 'a'.repeat(121) },
    });
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      screen.getByText('O nome deve ter no máximo 120 caracteres.'),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('mostra erro quando não consegue salvar', async () => {
    const user = userEvent.setup();
    renderEditForm(vi.fn().mockRejectedValue(new Error('falha')));

    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await screen.findByText(
        'Não foi possível salvar as alterações. Tente novamente.',
      ),
    ).toBeInTheDocument();
  });

  it.each([
    [
      403,
      'You do not own this trip',
      'Você não tem permissão para alterar esta viagem.',
    ],
    [404, 'Trip not found', 'Esta viagem não existe mais.'],
  ])(
    'no %i do back-end mostra o motivo e não deixa salvar de novo',
    async (status, message, expected) => {
      const user = userEvent.setup();
      renderEditForm(
        vi.fn().mockRejectedValue(new ApiError(status, { status, message })),
      );

      await user.click(
        screen.getByRole('button', { name: 'Salvar alterações' }),
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(expected);
      expect(
        screen.getByRole('button', { name: 'Salvar alterações' }),
      ).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled();
    },
  );

  it('lista os roteiros fora do novo período quando o back-end responde 409', async () => {
    const user = userEvent.setup();
    renderEditForm(vi.fn().mockRejectedValue(periodConflictError([porto])));

    fireEvent.change(screen.getByLabelText('Data de término'), {
      target: { value: '2027-01-15' },
    });
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await screen.findByText(/O novo período deixa de fora este roteiro/),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Porto · 17/01/2027 – 20/01/2027'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Não foi possível salvar as alterações. Tente novamente.',
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Salvar alterações' }),
    ).toBeEnabled();
  });

  it('esconde os conflitos quando as datas são alteradas', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(periodConflictError([porto]))
      .mockResolvedValue(undefined);
    renderEditForm(onSubmit);

    fireEvent.change(screen.getByLabelText('Data de término'), {
      target: { value: '2027-01-15' },
    });
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(
      await screen.findByText('Porto · 17/01/2027 – 20/01/2027'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Data de término'), {
      target: { value: '2027-01-21' },
    });

    expect(
      screen.queryByText('Porto · 17/01/2027 – 20/01/2027'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(onSubmit).toHaveBeenLastCalledWith({ endDate: '2027-01-21' });
  });

  it('mostra o erro de período no campo de término quando o back-end responde 400', async () => {
    const user = userEvent.setup();
    renderEditForm(
      vi.fn().mockRejectedValue(
        new ApiError(400, {
          status: 400,
          message: 'End date cannot be before start date',
        }),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await screen.findByText(
        'A data de término não pode ser antes da data de início.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Data de término')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});
