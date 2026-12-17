import { useEffect, useId, useState, type FormEvent } from 'react';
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
import {
  formatDuration,
  formatTime,
} from '../../../resources/api/trips/itinerary';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import { ApiError, getApiMessage } from '../../../resources/client/http';
import DayWarnings from './DayWarnings';
import {
  buildDaySave,
  DayRevisionError,
  draftSnapshot,
  fromActivity,
  fromCartItem,
  isCatalogPlace,
  localTimeInputProps,
  newVisit,
  nextFreeStart,
  shortTime,
  timeValue,
  validateActivity,
  type ActivityDraft,
} from './dayDraft';
import { formatLongDay, formatShortDay } from './showItinerary';
import '../day-editor.css';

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
  /** Abre com uma visita em branco, pronta para preencher. */
  startWithVisit?: boolean;
}

export default function TripDayEditor({
  tripId,
  source,
  days,
  onClose,
  onRefresh,
  notice,
  startWithVisit = false,
}: Props) {
  const { day } = source;
  const [departureTime, setDeparture] = useState(() =>
    shortTime(day.departureTime),
  );
  const [returnTime, setReturn] = useState(() => shortTime(day.returnTime));
  const [drafts, setDrafts] = useState(() => {
    const saved = day.activities.map((activity) =>
      fromActivity(activity, day.id),
    );
    return startWithVisit
      ? [
          ...saved,
          newVisit(day.id, nextFreeStart(saved, day.id, departureTime)),
        ]
      : saved;
  });
  const [expandedKey, setExpandedKey] = useState(() =>
    startWithVisit ? drafts[drafts.length - 1].key : '',
  );
  const [returnIds, setReturnIds] = useState<string[]>([]);
  const [cartId, setCartId] = useState('');
  const [error, setError] = useState('');
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const snapshot = draftSnapshot(
    { departureTime, returnTime },
    drafts,
    returnIds,
  );
  const [savedSnapshot] = useState(snapshot);
  const dirty = snapshot !== savedSnapshot;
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

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function requestClose() {
    if (dirty) setConfirmingDiscard(true);
    else onClose();
  }

  function addManual() {
    const visit = newVisit(
      day.id,
      nextFreeStart(drafts, day.id, departureTime),
    );
    changeDrafts([...drafts, visit]);
    setExpandedKey(visit.key);
  }

  function addFromCart() {
    const item = cartItems.find(({ id }) => id === cartId);
    if (!item) return;
    changeDrafts([
      ...drafts,
      fromCartItem(
        item,
        day.id,
        nextFreeStart(drafts, day.id, departureTime, item),
      ),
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
    const invalid = drafts.find((draft) => validateActivity(draft));
    const activityError = invalid && validateActivity(invalid);
    if (invalid) setExpandedKey(invalid.key);
    const validationError =
      windowError ||
      activityError ||
      (removedAll ? 'Para descartar todas as visitas, use Limpar dia.' : '');
    setError(validationError);
    if (!validationError) save.mutate(confirmation?.input);
  }

  const saveError =
    getApiMessage(save.error) ===
    'Activity scheduling violates its time constraint'
      ? 'A visita precisa respeitar o horário definido no carrinho.'
      : 'Não foi possível salvar o roteiro. Revise os dados e tente novamente.';

  return (
    <Modal
      titleId="trip-day-editor-title"
      size="wide"
      onClose={requestClose}
      allowClose={!pending}
    >
      <h2 id="trip-day-editor-title">
        Editar {formatLongDay(day.date).toLocaleLowerCase('pt-BR')}
      </h2>
      {notice && <p className="trip-schedule__notice">{notice}</p>}
      <form className="day-editor" autoComplete="off" onSubmit={submit}>
        <fieldset
          className="day-editor__fields"
          disabled={pending || stale !== null}
        >
          <div className="day-editor__window">
            <label>
              Saída
              <input
                className="form-control"
                name="departureTime"
                {...localTimeInputProps}
                value={departureTime}
                onChange={(event) => {
                  setDeparture(event.target.value);
                  save.reset();
                }}
                data-initial-focus={startWithVisit ? undefined : true}
              />
            </label>
            <label>
              Retorno
              <input
                className="form-control"
                name="returnTime"
                {...localTimeInputProps}
                value={returnTime}
                onChange={(event) => {
                  setReturn(event.target.value);
                  save.reset();
                }}
              />
            </label>
          </div>

          {drafts.length === 0 ? (
            <p className="day-editor__empty">
              Nenhuma visita neste dia. Adicione uma do carrinho ou crie a sua.
            </p>
          ) : (
            <ol className="day-editor__visits" aria-label="Visitas do dia">
              {drafts.map((draft, index) => (
                <VisitRow
                  key={draft.key}
                  draft={draft}
                  index={index}
                  total={drafts.length}
                  days={days}
                  expanded={draft.key === expandedKey}
                  onToggle={() =>
                    setExpandedKey(draft.key === expandedKey ? '' : draft.key)
                  }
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
            </ol>
          )}

          <div className="day-editor__add">
            {cart.isPending && (
              <LoadingState>Carregando itens do carrinho…</LoadingState>
            )}
            {cart.isError && (
              <ErrorState onRetry={() => void cart.refetch()}>
                Não foi possível carregar os itens do carrinho.
              </ErrorState>
            )}
            {cartItems.length > 0 && (
              <div className="day-editor__from-cart">
                <label>
                  Adicionar do carrinho
                  <select
                    className="form-control"
                    name="cartItemId"
                    value={cartId}
                    onChange={(event) => setCartId(event.target.value)}
                  >
                    <option value="">Selecione uma atração</option>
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
            <button
              className="form-button button-secondary"
              type="button"
              onClick={addManual}
            >
              <span aria-hidden="true">+</span> Nova visita manual
            </button>
          </div>
          {returnIds.length > 0 && (
            <p role="status">
              {returnIds.length === 1
                ? '1 visita volta ao carrinho ao salvar.'
                : `${returnIds.length} visitas voltam ao carrinho ao salvar.`}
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

        {confirmingDiscard ? (
          <div className="modal__actions day-editor__footer" role="alert">
            <p>Descartar as alterações que você não salvou?</p>
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() => setConfirmingDiscard(false)}
              autoFocus
            >
              Continuar editando
            </button>
            <button
              className="form-button trip-schedule__danger"
              type="button"
              onClick={onClose}
            >
              Descartar
            </button>
          </div>
        ) : (
          <div className="modal__actions day-editor__footer">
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
        )}
      </form>
    </Modal>
  );
}

/** Horário de término e restrição, resumidos em uma linha. */
function visitSummary(draft: ActivityDraft) {
  const start = timeValue(draft.startsAt);
  const duration = Number(draft.durationMinutes);
  const end = start + duration;
  return [
    Number.isFinite(end) && duration > 0
      ? `${formatDuration(duration)} · até ${formatTime(Math.floor(end))}${end >= 1440 ? ' do dia seguinte' : ''}`
      : 'Informe horário e duração',
    draft.timeConstraint === 'FIXED_START' &&
      `fixo às ${shortTime(draft.constraintStart ?? '')}`,
    draft.timeConstraint === 'WINDOW' &&
      `entre ${shortTime(draft.constraintStart ?? '')} e ${shortTime(draft.constraintEnd ?? '')}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function VisitRow({
  draft,
  index,
  total,
  days,
  expanded,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: {
  draft: ActivityDraft;
  index: number;
  total: number;
  days: TripDaySummary[];
  expanded: boolean;
  onToggle: () => void;
  onChange: (draft: ActivityDraft) => void;
  onMove: (offset: number) => void;
  onRemove: (returnToCart?: boolean) => void;
}) {
  const panelId = useId();
  const title = draft.name.trim() || `Nova visita ${index + 1}`;
  const isBlank = !draft.activity && !draft.cartItemId && !draft.name;

  return (
    <li className={`day-editor__visit${expanded ? ' is-expanded' : ''}`}>
      <fieldset>
        <legend className="sr-only">{title}</legend>
        <div className="day-editor__row">
          <label className="day-editor__time">
            <span className="sr-only">Horário de início</span>
            <input
              className="form-control"
              {...localTimeInputProps}
              value={draft.startsAt}
              onChange={(event) =>
                onChange({ ...draft, startsAt: event.target.value })
              }
            />
          </label>
          <div className="day-editor__summary">
            <strong>{title}</strong>
            <span>{visitSummary(draft)}</span>
          </div>
          <div className="day-editor__row-actions">
            <button
              type="button"
              aria-label={`Subir ${title}`}
              onClick={() => onMove(-1)}
              disabled={index === 0}
            >
              <span aria-hidden="true">↑</span>
            </button>
            <button
              type="button"
              aria-label={`Descer ${title}`}
              onClick={() => onMove(1)}
              disabled={index === total - 1}
            >
              <span aria-hidden="true">↓</span>
            </button>
            <button
              type="button"
              aria-label={`${expanded ? 'Fechar' : 'Editar'} ${title}`}
              aria-expanded={expanded}
              aria-controls={expanded ? panelId : undefined}
              onClick={onToggle}
            >
              {expanded ? 'Fechar' : 'Editar'}
            </button>
          </div>
        </div>
        {expanded && (
          <div className="day-editor__panel" id={panelId}>
            <label>
              Nome
              <input
                className="form-control"
                value={draft.name}
                placeholder="Ex.: Almoço com a família…"
                onChange={(event) =>
                  onChange({ ...draft, name: event.target.value })
                }
                required
                maxLength={160}
                autoFocus={isBlank}
                data-initial-focus={isBlank || undefined}
              />
            </label>
            <div className="trip-schedule__fields">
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
              {days.length > 1 && !draft.assignedDayId && (
                <label>
                  Dia da visita
                  <select
                    className="form-control"
                    value={draft.dayId}
                    onChange={(event) =>
                      onChange({ ...draft, dayId: event.target.value })
                    }
                  >
                    {days.map(({ id, date }, dayIndex) => (
                      <option value={id} key={id}>
                        Dia {dayIndex + 1} · {formatShortDay(date)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <label>
              Observação
              <textarea
                className="form-control"
                value={draft.description}
                placeholder="Ex.: comprar ingresso antes…"
                onChange={(event) =>
                  onChange({ ...draft, description: event.target.value })
                }
              />
            </label>
            {isCatalogPlace(draft) ? (
              <p className="trip-schedule__location-note">
                A localização vem do catálogo de lugares e não pode ser
                alterada.
              </p>
            ) : (
              <div className="trip-schedule__fields">
                <label>
                  Latitude
                  <input
                    className="form-control"
                    type="number"
                    placeholder="Se souber…"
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
                  Longitude
                  <input
                    className="form-control"
                    type="number"
                    placeholder="Se souber…"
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
            <div className="trip-schedule__actions">
              {draft.activity && (
                <button
                  className="form-button button-secondary"
                  type="button"
                  onClick={() => onRemove(true)}
                >
                  Devolver ao carrinho
                </button>
              )}
              <button
                className="trip-schedule__text-button"
                type="button"
                onClick={() => onRemove()}
              >
                Remover visita
              </button>
            </div>
          </div>
        )}
      </fieldset>
    </li>
  );
}
