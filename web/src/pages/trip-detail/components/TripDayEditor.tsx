import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import ActionButton from '../../../components/action-button/ActionButton';
import Modal from '../../../components/modal/Modal';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import type {
  SaveTripDaysInput,
  TripDayResponse,
  TripDaySummary,
  TripDayWarning,
} from '../../../resources/api/days/contract';
import {
  getDayConfirmation,
  getTripDay,
  saveTripDays,
} from '../../../resources/api/days/services';
import { formatDuration } from '../../../resources/api/trips/itinerary';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import { ApiError, getApiMessage } from '../../../resources/client/http';
import DayWarnings from './DayWarnings';
import {
  buildDaySave,
  DayRevisionError,
  fromActivity,
  isCatalogPlace,
  localTimeInputProps,
  timeValue,
  validateActivity,
  type ActivityDraft,
} from './dayDraft';

class DayConfirmationRequired extends Error {
  readonly input: SaveTripDaysInput;
  readonly warnings: TripDayWarning[];

  constructor(input: SaveTripDaysInput, warnings: TripDayWarning[]) {
    super('Ajuste os horários ou confirme os avisos para salvar.');
    this.input = input;
    this.warnings = warnings;
  }
}

interface Props {
  tripId: string;
  source: TripDayResponse;
  days: TripDaySummary[];
  onClose: () => void;
  onRefresh: () => Promise<unknown>;
  notice?: string;
}

export default function TripDayEditor({
  tripId,
  source,
  days,
  onClose,
  onRefresh,
  notice,
}: Props) {
  const { day } = source;
  const [departureTime, setDeparture] = useState(day.departureTime);
  const [returnTime, setReturn] = useState(day.returnTime);
  const [drafts, setDrafts] = useState(() =>
    day.activities.map((activity) => fromActivity(activity, day.id)),
  );
  const [returnIds, setReturnIds] = useState<string[]>([]);
  const [cartId, setCartId] = useState('');
  const [error, setError] = useState('');
  const cart = useTripCart(tripId);
  const cartItems = [
    ...(cart.data?.global ?? []),
    ...(cart.data?.days.find(({ dayId }) => dayId === day.id)?.items ?? []),
  ].filter(({ id }) => !drafts.some(({ cartItemId }) => cartItemId === id));

  const save = useMutation({
    mutationFn: async (confirmed?: SaveTripDaysInput) => {
      let input = confirmed;
      if (!input) {
        const destinationIds = [
          ...new Set(
            drafts.map(({ dayId }) => dayId).filter((id) => id !== day.id),
          ),
        ];
        const destinations = await Promise.all(
          destinationIds.map((id) => getTripDay(tripId, id)),
        );
        input = buildDaySave(
          source,
          { departureTime, returnTime },
          drafts,
          returnIds,
          destinations,
        );
      }
      try {
        return await saveTripDays(tripId, input);
      } catch (failure) {
        const confirmation = getDayConfirmation(failure, input.revision);
        if (confirmation)
          throw new DayConfirmationRequired(
            { ...input, confirmation: confirmation.token },
            confirmation.warnings,
          );
        if (failure instanceof ApiError && failure.status === 409)
          throw new DayRevisionError();
        throw failure;
      }
    },
    onSuccess: async () => {
      await onRefresh();
      onClose();
    },
  });
  const reload = useMutation({ mutationFn: onRefresh, onSuccess: onClose });
  const stale = save.error instanceof DayRevisionError ? save.error : null;
  const confirmation =
    save.error instanceof DayConfirmationRequired ? save.error : null;
  const pending = save.isPending || reload.isPending;

  function changeDrafts(items: ActivityDraft[]) {
    setDrafts(items);
    if (!stale) save.reset();
  }

  function addManual() {
    changeDrafts([
      ...drafts,
      {
        key: crypto.randomUUID(),
        dayId: day.id,
        name: '',
        description: '',
        startsAt: departureTime,
        durationMinutes: '',
        latitude: '',
        longitude: '',
        timeConstraint: 'FREE',
      },
    ]);
  }

  function addFromCart() {
    const item = cartItems.find(({ id }) => id === cartId);
    if (!item) return;
    changeDrafts([
      ...drafts,
      {
        key: item.id,
        dayId: day.id,
        cartItemId: item.id,
        placeId: item.placeId,
        assignedDayId: item.dayId,
        name: item.name,
        description: item.description ?? '',
        startsAt: item.constraintStart ?? departureTime,
        durationMinutes: String(item.durationMinutes),
        latitude: String(item.latitude ?? ''),
        longitude: String(item.longitude ?? ''),
        timeConstraint: item.timeConstraint,
        constraintStart: item.constraintStart,
        constraintEnd: item.constraintEnd,
      },
    ]);
    setCartId('');
  }

  function movePosition(index: number, offset: number) {
    const items = [...drafts];
    const targetIndex = index + offset;
    const current = items[index];
    const target = items[targetIndex];
    if (current.dayId === target.dayId) {
      // O roteiro salvo usa o horário antes da posição para ordenar a visita.
      items[index] = { ...target, startsAt: current.startsAt };
      items[targetIndex] = { ...current, startsAt: target.startsAt };
    } else {
      items[index] = target;
      items[targetIndex] = current;
    }
    changeDrafts(items);
  }

  function removeDraft(draft: ActivityDraft, returnToCart = false) {
    if (returnToCart && draft.activity)
      setReturnIds([...returnIds, draft.activity.id]);
    changeDrafts(drafts.filter(({ key }) => key !== draft.key));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || stale) return;
    const removedAll =
      !drafts.some(({ dayId }) => dayId === day.id) &&
      day.activities.some(
        ({ id }) =>
          !returnIds.includes(id) &&
          !drafts.some(({ activity }) => activity?.id === id),
      );
    const windowError =
      timeValue(departureTime) < timeValue(returnTime)
        ? ''
        : 'O horário de saída precisa ser anterior ao retorno.';
    const activityError = drafts.map(validateActivity).find(Boolean);
    const validationError =
      windowError ||
      activityError ||
      (removedAll ? 'Para descartar todas as atividades, use Limpar dia.' : '');
    setError(validationError);
    if (!validationError) save.mutate(confirmation?.input);
  }

  const saveError =
    getApiMessage(save.error) ===
    'Activity scheduling violates its time constraint'
      ? 'A atividade precisa respeitar a restrição de horário do carrinho.'
      : 'Não foi possível salvar o roteiro. Revise os dados e tente novamente.';

  return (
    <Modal
      titleId="trip-day-editor-title"
      onClose={onClose}
      allowClose={!pending}
    >
      <h2 id="trip-day-editor-title">
        Editar roteiro · {formatTripPeriod(day.date, day.date)}
      </h2>
      {notice && <p className="trip-schedule__notice">{notice}</p>}
      <form className="trip-schedule__form" onSubmit={submit}>
        <fieldset
          className="trip-schedule__form"
          disabled={pending || stale !== null}
        >
          <div className="trip-schedule__fields">
            <label>
              Saída
              <input
                className="form-control"
                {...localTimeInputProps}
                value={departureTime}
                onChange={(event) => {
                  setDeparture(event.target.value);
                  save.reset();
                }}
                data-initial-focus
              />
            </label>
            <label>
              Retorno
              <input
                className="form-control"
                {...localTimeInputProps}
                value={returnTime}
                onChange={(event) => {
                  setReturn(event.target.value);
                  save.reset();
                }}
              />
            </label>
          </div>
          <div className="trip-schedule__actions">
            <button
              className="form-button button-secondary"
              type="button"
              onClick={addManual}
            >
              Adicionar atividade manual
            </button>
          </div>
          {cart.isPending && (
            <LoadingState>Carregando itens do carrinho…</LoadingState>
          )}
          {cart.isError && (
            <ErrorState onRetry={() => void cart.refetch()}>
              Não foi possível carregar os itens do carrinho.
            </ErrorState>
          )}
          {cartItems.length > 0 && (
            <div className="trip-schedule__inline-field">
              <label>
                Item do carrinho para este dia
                <select
                  className="form-control"
                  value={cartId}
                  onChange={(event) => setCartId(event.target.value)}
                >
                  <option value="">Selecione um item</option>
                  {cartItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {formatDuration(item.durationMinutes)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="form-button button-secondary"
                type="button"
                onClick={addFromCart}
                disabled={!cartId}
              >
                Adicionar ao dia
              </button>
            </div>
          )}
          {drafts.map((draft, index) => (
            <ActivityFields
              key={draft.key}
              draft={draft}
              index={index}
              total={drafts.length}
              days={days}
              onChange={(item) =>
                changeDrafts(
                  drafts.map((previous) =>
                    previous.key === item.key ? item : previous,
                  ),
                )
              }
              onMove={(offset) => movePosition(index, offset)}
              onRemove={(returnToCart) => removeDraft(draft, returnToCart)}
            />
          ))}
          {returnIds.length > 0 && (
            <p role="status">
              {returnIds.length} atividade(s) serão devolvidas ao carrinho ao
              salvar.
            </p>
          )}
        </fieldset>
        {error && <ErrorState>{error}</ErrorState>}
        {stale && <ErrorState>{stale.message}</ErrorState>}
        {save.isError && !stale && !confirmation && (
          <ErrorState>{saveError}</ErrorState>
        )}
        {confirmation && (
          <ErrorState>
            <p>{confirmation.message}</p>
            <DayWarnings warnings={confirmation.warnings} days={days} />
          </ErrorState>
        )}
        <div className="trip-schedule__actions">
          <button
            className="form-button button-secondary"
            type="button"
            onClick={onClose}
            disabled={pending}
          >
            Cancelar
          </button>
          {stale ? (
            <ActionButton
              className="form-button button-primary"
              type="button"
              pending={reload.isPending}
              pendingLabel="Recarregando…"
              onClick={() => reload.mutate()}
            >
              Recarregar roteiro
            </ActionButton>
          ) : (
            <ActionButton
              className="form-button button-primary"
              type="submit"
              pending={save.isPending}
              pendingLabel="Salvando…"
            >
              {confirmation ? 'Confirmar avisos e salvar' : 'Salvar roteiro'}
            </ActionButton>
          )}
        </div>
      </form>
    </Modal>
  );
}

function ActivityFields({
  draft,
  index,
  total,
  days,
  onChange,
  onMove,
  onRemove,
}: {
  draft: ActivityDraft;
  index: number;
  total: number;
  days: TripDaySummary[];
  onChange: (draft: ActivityDraft) => void;
  onMove: (offset: number) => void;
  onRemove: (returnToCart?: boolean) => void;
}) {
  const start = timeValue(draft.startsAt);
  const end = start + Number(draft.durationMinutes);
  const validEnd = Number.isFinite(end) && Number(draft.durationMinutes) > 0;
  const endHours = validEnd
    ? String(Math.floor(end / 60) % 24).padStart(2, '0')
    : '';
  const endMinutes = validEnd
    ? String(Math.floor(end % 60)).padStart(2, '0')
    : '';

  return (
    <fieldset className="trip-schedule__activity trip-schedule__form">
      <legend>{draft.name.trim() || `Nova atividade ${index + 1}`}</legend>
      <label>
        Nome
        <input
          className="form-control"
          value={draft.name}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          required
          maxLength={160}
        />
      </label>
      <div className="trip-schedule__fields">
        <label>
          Horário de início
          <input
            className="form-control"
            {...localTimeInputProps}
            value={draft.startsAt}
            onChange={(event) =>
              onChange({ ...draft, startsAt: event.target.value })
            }
          />
        </label>
        <label>
          Duração em minutos
          <input
            className="form-control"
            type="number"
            min="1"
            max="1440"
            required
            value={draft.durationMinutes}
            onChange={(event) =>
              onChange({ ...draft, durationMinutes: event.target.value })
            }
          />
        </label>
      </div>
      {validEnd && (
        <p>
          Término estimado às {endHours}:{endMinutes}
          {end >= 1440 && ' do dia seguinte'}.
        </p>
      )}
      {draft.timeConstraint === 'FIXED_START' && (
        <p>Horário fixo às {draft.constraintStart}.</p>
      )}
      {draft.timeConstraint === 'WINDOW' && (
        <p>
          Janela de visita {draft.constraintStart} – {draft.constraintEnd}.
        </p>
      )}
      <label>
        Observações
        <textarea
          className="form-control"
          value={draft.description}
          onChange={(event) =>
            onChange({ ...draft, description: event.target.value })
          }
        />
      </label>
      {isCatalogPlace(draft) ? (
        <p className="trip-schedule__location-note">
          A localização vem do catálogo de lugares e não pode ser alterada.
        </p>
      ) : (
        <div className="trip-schedule__fields">
          <label>
            Latitude <span>(opcional)</span>
            <input
              className="form-control"
              type="number"
              step="0.000001"
              min="-90"
              max="90"
              value={draft.latitude}
              onChange={(event) =>
                onChange({ ...draft, latitude: event.target.value })
              }
            />
          </label>
          <label>
            Longitude <span>(opcional)</span>
            <input
              className="form-control"
              type="number"
              step="0.000001"
              min="-180"
              max="180"
              value={draft.longitude}
              onChange={(event) =>
                onChange({ ...draft, longitude: event.target.value })
              }
            />
          </label>
        </div>
      )}
      {days.length > 1 && !draft.assignedDayId && (
        <label>
          Dia da atividade
          <select
            className="form-control"
            value={draft.dayId}
            onChange={(event) =>
              onChange({ ...draft, dayId: event.target.value })
            }
          >
            {days.map(({ id, date }) => (
              <option value={id} key={id}>
                {formatTripPeriod(date, date)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="trip-schedule__actions">
        <button
          className="form-button button-secondary"
          type="button"
          onClick={() => onMove(-1)}
          disabled={index === 0}
        >
          Subir posição
        </button>
        <button
          className="form-button button-secondary"
          type="button"
          onClick={() => onMove(1)}
          disabled={index === total - 1}
        >
          Descer posição
        </button>
        <button
          className="form-button button-secondary"
          type="button"
          onClick={() => onRemove()}
        >
          Remover
        </button>
        {draft.activity && (
          <button
            className="form-button button-secondary"
            type="button"
            onClick={() => onRemove(true)}
          >
            Devolver ao carrinho
          </button>
        )}
      </div>
    </fieldset>
  );
}
