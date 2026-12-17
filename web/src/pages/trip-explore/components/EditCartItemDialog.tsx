import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import ActionButton from '../../../components/action-button/ActionButton';
import Modal from '../../../components/modal/Modal';
import { ErrorState } from '../../../components/request-state/RequestState';
import type {
  TimeConstraint,
  TripCartItem,
  UpdateTripCartItemTimeConstraint,
} from '../../../resources/api/trip-discovery/contract';
import { useRefreshTripDiscovery } from '../../../resources/api/trip-discovery/queries';
import {
  deleteTripCartItem,
  updateTripCartItem,
  updateTripCartItemTimeConstraint,
} from '../../../resources/api/trip-discovery/services';
import {
  CartDayField,
  CartDurationField,
  type CartDayOption,
} from './CartFields';
import { cartErrorMessage } from './planningCartFormat';

export type CartItemAction = 'adjust' | 'remove';

const CONSTRAINT_TYPES: TimeConstraint[] = ['FREE', 'FIXED_START', 'WINDOW'];
const CONSTRAINT_NAMES: Record<TimeConstraint, string> = {
  FREE: 'Livre: o roteiro escolhe',
  FIXED_START: 'Começar em um horário fixo',
  WINDOW: 'Dentro de um intervalo',
};

const ACTION_TITLES: Record<CartItemAction, string> = {
  adjust: 'Ajustar visita',
  remove: 'Remover item',
};

const ACTION_ERRORS: Record<CartItemAction, string> = {
  adjust:
    'Não foi possível salvar o ajuste. Confira o dia, a duração e o horário.',
  remove: 'Não foi possível remover o item. Tente novamente.',
};

const TIME_PATTERN =
  '(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9](?:[.][0-9]{1,6})?)?';

function toSeconds(time: string) {
  const [hours, minutes, seconds = 0] = time.split(':').map(Number);
  return (hours * 60 + minutes) * 60 + seconds;
}

export default function EditCartItemDialog({
  tripId,
  item,
  days,
  action,
  onClose,
  onSaved,
}: {
  tripId: string;
  item: TripCartItem;
  days: CartDayOption[];
  action: CartItemAction;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [dayId, setDayId] = useState(item.dayId ?? '');
  const [duration, setDuration] = useState(String(item.durationMinutes));
  const [type, setType] = useState(item.timeConstraint);
  const [start, setStart] = useState(item.constraintStart ?? '');
  const [end, setEnd] = useState(item.constraintEnd ?? '');
  const [localError, setLocalError] = useState('');
  const refresh = useRefreshTripDiscovery(tripId);

  async function saveAdjustment() {
    const minutes = Number(duration);
    const constraint: UpdateTripCartItemTimeConstraint =
      type === 'WINDOW'
        ? { type, start, end }
        : type === 'FIXED_START'
          ? { type, start }
          : { type };
    const changesVisit =
      minutes !== item.durationMinutes || dayId !== (item.dayId ?? '');
    const changesConstraint =
      type !== item.timeConstraint ||
      (type !== 'FREE' && start !== (item.constraintStart ?? '')) ||
      (type === 'WINDOW' && end !== (item.constraintEnd ?? ''));
    let outsideHours = false;

    const saveVisit = async () => {
      if (!changesVisit) return;
      await updateTripCartItem(tripId, item.id, {
        ...(dayId && dayId !== item.dayId && { dayId }),
        durationMinutes: minutes,
      });
    };
    const saveConstraint = async () => {
      if (!changesConstraint) return;
      const { warnings } = await updateTripCartItemTimeConstraint(
        tripId,
        item.id,
        constraint,
      );
      outsideHours = warnings.includes('OUTSIDE_OPENING_HOURS');
    };

    // A janela precisa comportar a duração a cada chamada: ao aumentar a
    // visita, a janela muda antes; ao diminuir, depois.
    if (minutes > item.durationMinutes) {
      await saveConstraint();
      await saveVisit();
    } else {
      await saveVisit();
      await saveConstraint();
    }
    return outsideHours
      ? 'Visita ajustada, mas o horário fica fora do funcionamento registrado.'
      : 'Visita ajustada.';
  }

  const actionMutation = useMutation({
    mutationFn: async () => {
      if (action === 'remove') {
        await deleteTripCartItem(tripId, item.id);
        return 'Item removido do carrinho.';
      }
      return saveAdjustment();
    },
    onSuccess: async (message) => {
      await refresh(action === 'remove' ? 'explore' : 'cart');
      onSaved(message);
    },
    // Dia e horário são salvos em chamadas separadas: uma pode ter passado.
    onError: () => refresh('cart'),
  });
  const { isPending } = actionMutation;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    setLocalError('');
    if (
      action === 'adjust' &&
      type === 'WINDOW' &&
      toSeconds(end) - toSeconds(start) < Number(duration) * 60
    ) {
      setLocalError(
        'A janela de visita deve ter pelo menos a duração da visita.',
      );
      return;
    }
    actionMutation.mutate();
  }

  return (
    <Modal
      role={action === 'remove' ? 'alertdialog' : 'dialog'}
      titleId="edit-cart-item-title"
      descriptionId={action === 'remove' ? 'edit-cart-item-name' : undefined}
      onClose={onClose}
      allowClose={!isPending}
    >
      <h2 id="edit-cart-item-title">{ACTION_TITLES[action]}</h2>
      <p id="edit-cart-item-name">{item.name}</p>

      <form className="cart-form" autoComplete="off" onSubmit={submit}>
        {action === 'adjust' && (
          <fieldset disabled={isPending}>
            <CartDurationField value={duration} onChange={setDuration} />
            {days.length > 0 && (
              <CartDayField
                days={days}
                value={dayId}
                placeholder={item.dayId ? undefined : 'Qualquer dia'}
                onChange={setDayId}
              />
            )}
            <label>
              Horário da visita
              <select
                className="form-control"
                name="type"
                value={type}
                onChange={(event) =>
                  setType(event.target.value as TimeConstraint)
                }
              >
                {CONSTRAINT_TYPES.map((kind) => (
                  <option key={kind} value={kind}>
                    {CONSTRAINT_NAMES[kind]}
                  </option>
                ))}
              </select>
            </label>
            {type !== 'FREE' && (
              <TimeField
                label="Início"
                name="start"
                value={start}
                onChange={setStart}
              />
            )}
            {type === 'WINDOW' && (
              <TimeField label="Fim" name="end" value={end} onChange={setEnd} />
            )}
            {type !== 'FREE' && (
              <p className="cart-form__hint">
                Formato de 24 horas, como 14:30.
              </p>
            )}
          </fieldset>
        )}

        {localError ? (
          <ErrorState>{localError}</ErrorState>
        ) : (
          actionMutation.isError && (
            <ErrorState>
              {cartErrorMessage(actionMutation.error, ACTION_ERRORS[action])}
            </ErrorState>
          )
        )}

        <div className="modal__actions">
          {action === 'remove' && (
            <button
              className="form-button button-secondary"
              type="button"
              data-initial-focus
              disabled={isPending}
              onClick={onClose}
            >
              Cancelar
            </button>
          )}
          <ActionButton
            pending={isPending}
            pendingLabel={action === 'remove' ? 'Removendo…' : 'Salvando…'}
            className="form-button button-primary"
            type="submit"
          >
            {action === 'remove' ? 'Remover do carrinho' : 'Salvar'}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function TimeField({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <input
        className="form-control"
        type="text"
        name={name}
        pattern={TIME_PATTERN}
        maxLength={15}
        required
        placeholder="14:30"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
