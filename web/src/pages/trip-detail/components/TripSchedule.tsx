import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import ActionButton from '../../../components/action-button/ActionButton';
import Modal from '../../../components/modal/Modal';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useSession } from '../../../providers/session';
import type {
  ScheduledActivity,
  TripDay,
  TripDayResponse,
  TripDaySummary,
} from '../../../resources/api/days/contract';
import {
  tripDayKeys,
  useTripDay,
  useTripDays,
} from '../../../resources/api/days/queries';
import { clearTripDay } from '../../../resources/api/days/services';
import type { TripItinerary } from '../../../resources/api/itineraries/contract';
import { useTripItineraries } from '../../../resources/api/itineraries/queries';
import type { Destination } from '../../../resources/api/destinations/contract';
import {
  tripDiscoveryKeys,
  useTripCart,
} from '../../../resources/api/trip-discovery/queries';
import { formatDuration } from '../../../resources/api/trips/itinerary';
import { toLocalDate } from '../../../resources/api/trips/tripStatus';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';
import { ApiError } from '../../../resources/client/http';
import DayView from './DayView';
import DayWarnings from './DayWarnings';
import EmptyDay from './EmptyDay';
import GenerateItineraryDialog from './GenerateItineraryDialog';
import { buildRouteLegs, formatDistance, sumLegs } from './routeEstimate';
import {
  formatLongDay,
  formatShortDay,
  ITINERARY_TITLE_ID,
  showItinerary,
} from './showItinerary';
import SurpriseItineraryDialog from './SurpriseItineraryDialog';
import TripDayEditor from './TripDayEditor';
import VisitNoteDialog from './VisitNoteDialog';
import { stopsOn } from './tripStops';
import '../schedule.css';

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

type Dialog =
  | { type: 'day'; source: TripDayResponse }
  | { type: 'trip' }
  | { type: 'surprise'; dayIds?: string[]; stopId?: string };

/** Dia pedido na URL; sem ele, hoje (durante a viagem) ou o primeiro dia. */
function findDayIndex(days: TripDaySummary[], requested: string | null) {
  const number = Number(requested);
  if (Number.isInteger(number) && number >= 1 && number <= days.length)
    return number - 1;
  const today = toLocalDate();
  return Math.max(
    0,
    days.findIndex(({ date }) => date === today),
  );
}

export default function TripSchedule({
  tripId,
  destination,
}: {
  tripId: string;
  destination: Destination | null;
}) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const query = useTripDays(tripId);
  const stops = useTripItineraries(tripId).data?.content ?? [];
  const days = query.data?.days ?? [];
  const activeIndex = findDayIndex(days, params.get('dia'));
  const activeDay = days[activeIndex];
  const activeStops = activeDay ? stopsOn(stops, activeDay.date) : [];
  const visits = days.reduce((total, day) => total + day.activityCount, 0);
  const freeDays = days.filter(({ activityCount }) => !activityCount).length;
  const cameFromGeneration = Boolean(
    (location.state as { showItinerary?: boolean } | null)?.showItinerary,
  );

  useEffect(() => {
    if (cameFromGeneration) showItinerary();
  }, [cameFromGeneration]);

  function daySearch(number: number) {
    const next = new URLSearchParams(params);
    next.set('dia', String(number));
    return next;
  }

  function showResult(dayId?: string) {
    setDialog(null);
    const index = days.findIndex(({ id }) => id === dayId);
    if (index >= 0)
      setParams(daySearch(index + 1), {
        replace: true,
        preventScrollReset: true,
      });
    showItinerary();
  }

  return (
    <section className="trip-roteiro" aria-labelledby={ITINERARY_TITLE_ID}>
      <header className="trip-roteiro__header">
        <h2
          className="trip-roteiro__title"
          id={ITINERARY_TITLE_ID}
          tabIndex={-1}
        >
          Seu roteiro
        </h2>
        {visits > 0 && (
          <p className="trip-roteiro__summary">
            {plural(visits, 'visita', 'visitas')} em{' '}
            {plural(days.length - freeDays, 'dia', 'dias')}
            {freeDays > 0 &&
              ` · ${plural(freeDays, 'dia livre', 'dias livres')}`}
          </p>
        )}
      </header>

      {query.isPending && (
        <LoadingState>Carregando dias da viagem…</LoadingState>
      )}
      {query.isError && (
        <ErrorState onRetry={() => void query.refetch()}>
          Não foi possível carregar os dias da viagem.
        </ErrorState>
      )}
      {query.data && days.length === 0 && (
        <p role="status">Nenhum dia disponível nesta viagem.</p>
      )}
      {activeDay && (
        <>
          <nav className="trip-roteiro__days" aria-label="Dias da viagem">
            {days.map(({ id, date, activityCount }, index) => (
              <Link
                key={id}
                className="trip-roteiro__day"
                to={{ search: daySearch(index + 1).toString() }}
                replace
                preventScrollReset
                aria-current={index === activeIndex ? 'true' : undefined}
              >
                <span className="trip-roteiro__day-number">
                  Dia {index + 1}
                </span>
                <span className="trip-roteiro__day-date">
                  {formatShortDay(date)}
                </span>
                <DayStops stops={stopsOn(stops, date)} />
                <span className="trip-roteiro__day-count">
                  {activityCount === 0
                    ? 'Livre'
                    : plural(activityCount, 'visita', 'visitas')}
                </span>
              </Link>
            ))}
          </nav>
          <SelectedDay
            key={activeDay.id}
            tripId={tripId}
            dayId={activeDay.id}
            days={days}
            stops={activeStops}
            onGenerateDay={(source) => setDialog({ type: 'day', source })}
            onGenerateTrip={() => setDialog({ type: 'trip' })}
            onSurprise={() =>
              setDialog({
                type: 'surprise',
                // Viagem vazia: todos os dias do destino sugerido.
                dayIds: visits > 0 ? [activeDay.id] : undefined,
                stopId: findExplorableStop(activeStops),
              })
            }
          />
        </>
      )}
      {dialog?.type === 'day' && (
        <GenerateItineraryDialog
          tripId={tripId}
          revision={dialog.source.revision}
          day={dialog.source.day}
          onClose={() => setDialog(null)}
          onViewResult={showResult}
        />
      )}
      {dialog?.type === 'trip' && query.data && (
        <GenerateItineraryDialog
          tripId={tripId}
          revision={query.data.revision}
          day={null}
          onClose={() => setDialog(null)}
          onViewResult={showResult}
        />
      )}
      {dialog?.type === 'surprise' && (
        <SurpriseItineraryDialog
          tripId={tripId}
          tripDestination={destination}
          days={days}
          initialDayIds={dialog.dayIds}
          initialStopId={dialog.stopId}
          onClose={() => setDialog(null)}
          onViewResult={showResult}
        />
      )}
    </section>
  );
}

/** Parada do dia que já tem destino para buscar atrações. */
function findExplorableStop(stops: TripItinerary[]) {
  return stops.find(({ destinationId }) => destinationId)?.id;
}

function DayStops({ stops }: { stops: TripItinerary[] }) {
  if (stops.length === 0) return null;
  return (
    <span className="trip-roteiro__day-stop">
      {stops[0].name}
      {stops.length > 1 && ` +${stops.length - 1}`}
    </span>
  );
}

function DayStats({ day }: { day: TripDay }) {
  const totals = sumLegs(buildRouteLegs(day.activities));
  return (
    <ul className="trip-roteiro__stats" aria-label="Resumo do dia">
      <li>
        Saída {day.departureTime.slice(0, 5)} · Retorno{' '}
        {day.returnTime.slice(0, 5)}
      </li>
      <li>{plural(day.activities.length, 'visita', 'visitas')}</li>
      {totals.minutes > 0 && (
        <li>
          {formatDistance(totals.distanceKm)} · {formatDuration(totals.minutes)}{' '}
          de deslocamento
        </li>
      )}
    </ul>
  );
}

function SelectedDay({
  tripId,
  dayId,
  days,
  stops,
  onGenerateDay,
  onGenerateTrip,
  onSurprise,
}: {
  tripId: string;
  dayId: string;
  days: TripDaySummary[];
  /** Paradas que incluem este dia. */
  stops: TripItinerary[];
  onGenerateDay: (source: TripDayResponse) => void;
  onGenerateTrip: () => void;
  onSurprise: () => void;
}) {
  const { uid } = useSession();
  const client = useQueryClient();
  const query = useTripDay(tripId, dayId);
  const cart = useTripCart(tripId);
  const [editing, setEditing] = useState<{
    source: TripDayResponse;
    notice?: string;
    startWithVisit?: boolean;
  } | null>(null);
  const [noting, setNoting] = useState<ScheduledActivity | null>(null);
  const [clearing, setClearing] = useState<TripDayResponse | null>(null);

  async function refreshDays() {
    await client.invalidateQueries({ queryKey: tripDayKeys.all(uid, tripId) });
  }

  async function refreshAfterSave() {
    await Promise.all([
      refreshDays(),
      client.invalidateQueries({
        queryKey: tripDiscoveryKeys.cart(uid, tripId),
      }),
      client.invalidateQueries({
        queryKey: tripDiscoveryKeys.explore(uid, tripId),
      }),
    ]);
  }

  if (query.isPending)
    return <LoadingState>Carregando roteiro do dia…</LoadingState>;
  if (query.isError)
    return (
      <ErrorState onRetry={() => void query.refetch()}>
        Não foi possível carregar o roteiro do dia.
      </ErrorState>
    );
  const { day } = query.data;
  const dayItems =
    cart.data?.days.find((item) => item.dayId === day.id)?.items.length ?? 0;
  const globalItems = cart.data?.global.length ?? 0;
  const isEmpty = day.activities.length === 0;

  return (
    <>
      <div className="trip-roteiro__day-bar">
        <div>
          <h3 className="trip-roteiro__day-title">{formatLongDay(day.date)}</h3>
          {stops.length > 0 && (
            <p className="trip-roteiro__day-stops">
              {stops.length === 1 ? 'Parada' : 'Paradas'}:{' '}
              {stops.map(({ name }) => name).join(', ')}
            </p>
          )}
          {!isEmpty && <DayStats day={day} />}
        </div>
        {!isEmpty && (
          <div className="trip-roteiro__toolbar">
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() => setEditing({ source: query.data })}
            >
              Editar dia
            </button>
            <button
              className="trip-schedule__text-button"
              type="button"
              onClick={() => setClearing(query.data)}
            >
              Limpar dia
            </button>
          </div>
        )}
      </div>
      {isEmpty ? (
        <EmptyDay
          tripId={tripId}
          stopId={findExplorableStop(stops)}
          tripIsEmpty={days.every(({ activityCount }) => !activityCount)}
          dayItems={dayItems}
          globalItems={globalItems}
          onGenerateDay={() => onGenerateDay(query.data)}
          onGenerateTrip={onGenerateTrip}
          onSurprise={onSurprise}
          onManual={() =>
            setEditing({ source: query.data, startWithVisit: true })
          }
        />
      ) : (
        <>
          {dayItems > 0 && (
            <div className="trip-roteiro__pending">
              <p>
                {plural(
                  dayItems,
                  'atração do carrinho reservada para este dia ainda está fora do roteiro.',
                  'atrações do carrinho reservadas para este dia ainda estão fora do roteiro.',
                )}
              </p>
              <button
                className="form-button button-secondary"
                type="button"
                onClick={() => onGenerateDay(query.data)}
              >
                Incluir no roteiro
              </button>
            </div>
          )}
          <DayWarnings warnings={day.warnings} days={days} />
          <DayView
            day={day}
            tripId={tripId}
            onEditNote={setNoting}
            onApplyOrder={(activities) =>
              setEditing({
                source: { ...query.data, day: { ...day, activities } },
                notice:
                  'Aplicamos a ordem sugerida e recalculamos os horários com o deslocamento estimado. Revise e salve para confirmar.',
              })
            }
          />
        </>
      )}
      {editing && (
        <TripDayEditor
          tripId={tripId}
          source={editing.source}
          notice={editing.notice}
          startWithVisit={editing.startWithVisit}
          days={days}
          onClose={() => setEditing(null)}
          onRefresh={refreshAfterSave}
        />
      )}
      {noting && (
        <VisitNoteDialog
          tripId={tripId}
          dayId={day.id}
          activity={noting}
          onClose={() => setNoting(null)}
          onRefresh={refreshDays}
        />
      )}
      {clearing && (
        <ClearDayDialog
          tripId={tripId}
          source={clearing}
          onClose={() => setClearing(null)}
          onRefresh={refreshAfterSave}
        />
      )}
    </>
  );
}

function ClearDayDialog({
  tripId,
  source,
  onClose,
  onRefresh,
}: {
  tripId: string;
  source: TripDayResponse;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}) {
  async function finish() {
    await onRefresh();
    onClose();
  }

  const deletion = useMutation({
    mutationFn: () => clearTripDay(tripId, source.day.id, source.revision),
    onSuccess: finish,
  });
  const reload = useMutation({ mutationFn: finish });
  const stale =
    deletion.error instanceof ApiError && deletion.error.status === 409;
  const pending = deletion.isPending || reload.isPending;

  return (
    <Modal
      titleId="clear-trip-day-title"
      descriptionId="clear-trip-day-description"
      role="alertdialog"
      onClose={onClose}
      allowClose={!pending}
    >
      <h2 id="clear-trip-day-title">Limpar dia</h2>
      <p id="clear-trip-day-description">
        Confirma a exclusão de todas as visitas do dia{' '}
        {formatTripPeriod(source.day.date, source.day.date)}?
      </p>
      {deletion.isError && (
        <ErrorState>
          {stale
            ? 'O roteiro foi atualizado. Recarregue o dia para conferir as visitas.'
            : 'Não foi possível limpar o dia. Tente novamente.'}
        </ErrorState>
      )}
      <div className="modal__actions">
        <button
          className="form-button button-secondary"
          type="button"
          onClick={onClose}
          disabled={pending}
          data-initial-focus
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
            className="form-button trip-schedule__danger"
            type="button"
            pending={deletion.isPending}
            pendingLabel="Limpando…"
            onClick={() => deletion.mutate()}
          >
            Limpar visitas
          </ActionButton>
        )}
      </div>
    </Modal>
  );
}
