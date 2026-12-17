import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import Modal from '../../../components/modal/Modal';
import ActionButton from '../../../components/action-button/ActionButton';
import { ErrorState } from '../../../components/request-state/RequestState';
import type {
  AddTripCartItem,
  ExploreCard,
} from '../../../resources/api/trip-discovery/contract';
import { useRefreshTripDiscovery } from '../../../resources/api/trip-discovery/queries';
import { addTripCartItem } from '../../../resources/api/trip-discovery/services';
import {
  CartDayField,
  CartDurationField,
  type CartDayOption,
} from './CartFields';
import {
  CART_WARNING_LABELS,
  cartErrorMessage,
  getCartConflict,
} from './planningCartFormat';

export default function AddCartItemDialog({
  tripId,
  place,
  days,
  onClose,
  onSaved,
}: {
  tripId: string;
  place: ExploreCard;
  days: CartDayOption[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [duration, setDuration] = useState(
    place.estimatedDurationMinutes == null
      ? ''
      : String(place.estimatedDurationMinutes),
  );
  const [dayId, setDayId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const notice = useRef<HTMLDivElement>(null);
  const refresh = useRefreshTripDiscovery(tripId);
  const add = useMutation({
    mutationFn: (input: AddTripCartItem) => addTripCartItem(tripId, input),
    onSuccess: async (result) => {
      const scheduled = 'activity' in result;
      await refresh(scheduled ? 'schedule' : 'explore');
      onSaved(
        scheduled
          ? 'Atração adicionada ao roteiro.'
          : 'Atração adicionada ao carrinho.',
      );
    },
  });
  const conflict = getCartConflict(add.error);
  const pendingInput = add.variables;

  useEffect(() => {
    if (conflict) notice.current?.focus();
  }, [conflict]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (conflict || add.isPending) return;
    add.mutate({
      source: place.source,
      externalId: place.externalId,
      durationMinutes: Number(duration),
      ...(dayId && { dayId }),
      ...(dayId && startsAt && { startsAt }),
    });
  }

  return (
    <Modal
      titleId="add-cart-item-title"
      onClose={onClose}
      allowClose={!add.isPending}
    >
      <h2 id="add-cart-item-title">Adicionar {place.name}</h2>
      <form
        className="planning-cart__editor"
        autoComplete="off"
        onSubmit={submit}
      >
        <fieldset disabled={add.isPending || Boolean(conflict)}>
          <CartDurationField value={duration} onChange={setDuration} />
          {days.length > 0 && (
            <CartDayField
              days={days}
              value={dayId}
              placeholder="Qualquer dia"
              onChange={setDayId}
            />
          )}
          {dayId && (
            <label>
              Horário de início (opcional)
              <input
                className="form-control"
                type="time"
                name="startsAt"
                step={1}
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
              />
            </label>
          )}
        </fieldset>

        {conflict && pendingInput ? (
          <div
            className="planning-cart__notice"
            ref={notice}
            tabIndex={-1}
            role="alert"
          >
            <p>Confirme a inclusão para prosseguir.</p>
            <ul>
              {conflict.warnings.map((warning, index) => (
                <li key={`${warning.code}-${index}`}>
                  {CART_WARNING_LABELS[warning.code] ??
                    'A atividade gerou um aviso.'}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          add.isError && (
            <ErrorState>
              {cartErrorMessage(
                add.error,
                'Não foi possível adicionar esta atração. Confira o dia e a duração.',
              )}
            </ErrorState>
          )
        )}

        <div className="planning-cart__actions">
          <button
            className="form-button button-secondary"
            type="button"
            disabled={add.isPending}
            onClick={onClose}
          >
            Cancelar
          </button>
          {conflict && pendingInput ? (
            <button
              className="form-button button-primary"
              type="button"
              onClick={() =>
                add.mutate({
                  ...pendingInput,
                  confirmation: conflict.confirmation,
                })
              }
            >
              Confirmar inclusão
            </button>
          ) : (
            <ActionButton
              pending={add.isPending}
              pendingLabel="Adicionando…"
              className="form-button button-primary"
              type="submit"
            >
              Adicionar
            </ActionButton>
          )}
        </div>
      </form>
    </Modal>
  );
}
