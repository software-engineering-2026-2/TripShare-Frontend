import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import ActionButton from '../../../components/action-button/ActionButton';
import Modal from '../../../components/modal/Modal';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useSession } from '../../../providers/session';
import type {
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
import { tripDiscoveryKeys } from '../../../resources/api/trip-discovery/queries';
import {
  formatDayLabel,
  formatDuration,
  getTimeOfDay,
  TIME_OF_DAY,
  toMinutes,
  type TimeOfDay,
} from '../../../resources/api/trips/itinerary';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';
import { ApiError } from '../../../resources/client/http';
import DayWarnings from './DayWarnings';
import GenerateItineraryDialog from './GenerateItineraryDialog';
import TripDayEditor from './TripDayEditor';
import TripItineraries from './TripItineraries';
import '../schedule.css';

interface Props {
  tripId: string;
  startDate?: string;
  endDate?: string;
}

export default function TripSchedule({ tripId, startDate, endDate }: Props) {
  const [selectedId, setSelectedId] = useState('');
  const [generation, setGeneration] = useState<{
    revision: number;
    day: TripDayResponse['day'] | null;
  } | null>(null);
  const query = useTripDays(tripId);
  const days = query.data?.days ?? [];
  const activeId = days.find(({ id }) => id === selectedId)?.id ?? days[0]?.id;

  return (
    <div className="trip-schedule">
      <section
        className="trip-detail__panel trip-schedule__section"
        aria-labelledby="trip-days-title"
      >
        <div className="trip-schedule__header">
          <h2 className="trip-detail__panel-title" id="trip-days-title">
            Roteiro diário
          </h2>
          {query.data && days.length > 0 && (
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() =>
                setGeneration({ revision: query.data.revision, day: null })
              }
            >
              Gerar roteiros da viagem
            </button>
          )}
        </div>
        {query.isPending && (
          <LoadingState>Carregando dias da viagem...</LoadingState>
        )}
        {query.isError && (
          <ErrorState onRetry={() => void query.refetch()}>
            Não foi possível carregar os dias da viagem.
          </ErrorState>
        )}
        {query.data && days.length === 0 && (
          <p role="status">Nenhum dia disponível nesta viagem.</p>
        )}
        {activeId && (
          <>
            <nav className="trip-detail__days" aria-label="Dias da viagem">
              {days.map(({ id }, index) => (
                <button
                  key={id}
                  className="trip-detail__day-button"
                  type="button"
                  aria-pressed={id === activeId}
                  onClick={() => setSelectedId(id)}
                >
                  {formatDayLabel(days[0].date, index + 1)}
                </button>
              ))}
            </nav>
            <SelectedDay
              key={activeId}
              tripId={tripId}
              dayId={activeId}
              days={days}
              onGenerate={setGeneration}
            />
          </>
        )}
      </section>
      {generation && (
        <GenerateItineraryDialog
          tripId={tripId}
          revision={generation.revision}
          day={generation.day}
          onClose={() => setGeneration(null)}
        />
      )}
      <TripItineraries
        tripId={tripId}
        startDate={startDate}
        endDate={endDate}
      />
    </div>
  );
}

function SelectedDay({
  tripId,
  dayId,
  days,
  onGenerate,
}: {
  tripId: string;
  dayId: string;
  days: TripDaySummary[];
  onGenerate: (source: TripDayResponse) => void;
}) {
  const { uid } = useSession();
  const client = useQueryClient();
  const query = useTripDay(tripId, dayId);
  const [editing, setEditing] = useState<TripDayResponse | null>(null);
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
    return <LoadingState>Carregando roteiro do dia...</LoadingState>;
  if (query.isError)
    return (
      <ErrorState onRetry={() => void query.refetch()}>
        Não foi possível carregar o roteiro do dia.
      </ErrorState>
    );
  const { day } = query.data;

  return (
    <>
      <div className="trip-schedule__header">
        <h3>{formatTripPeriod(day.date, day.date)}</h3>
        <div className="trip-schedule__actions">
          <button
            className="form-button button-secondary"
            type="button"
            onClick={() => onGenerate(query.data)}
          >
            Gerar roteiro do dia
          </button>
          <button
            className="form-button button-primary"
            type="button"
            onClick={() => setEditing(query.data)}
          >
            {day.activities.length === 0 ? 'Montar roteiro' : 'Editar roteiro'}
          </button>
          {day.activities.length > 0 && (
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() => setClearing(query.data)}
            >
              Limpar dia
            </button>
          )}
        </div>
      </div>
      <DayWarnings warnings={day.warnings} days={days} />
      <DayTimeline day={day} />
      {editing && (
        <TripDayEditor
          tripId={tripId}
          source={editing}
          days={days}
          onClose={() => setEditing(null)}
          onRefresh={refreshAfterSave}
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
        Confirma a exclusão de todas as atividades do dia{' '}
        {formatTripPeriod(source.day.date, source.day.date)}?
      </p>
      {deletion.isError && (
        <ErrorState>
          {stale
            ? 'O roteiro foi atualizado. Recarregue o dia para conferir as atividades.'
            : 'Não foi possível limpar o dia. Tente novamente.'}
        </ErrorState>
      )}
      <div className="trip-schedule__actions">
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
            pendingLabel="Recarregando..."
            onClick={() => reload.mutate()}
          >
            Recarregar roteiro
          </ActionButton>
        ) : (
          <ActionButton
            className="form-button trip-schedule__danger"
            type="button"
            pending={deletion.isPending}
            pendingLabel="Limpando..."
            onClick={() => deletion.mutate()}
          >
            Limpar atividades
          </ActionButton>
        )}
      </div>
    </Modal>
  );
}

function DayTimeline({ day }: { day: TripDay }) {
  const groups = new Map<
    TimeOfDay,
    { activity: TripDay['activities'][number]; index: number }[]
  >();
  day.activities.forEach((activity, index) => {
    const shift = getTimeOfDay(toMinutes(activity.startsAt));
    const group = groups.get(shift) ?? [];
    group.push({ activity, index });
    groups.set(shift, group);
  });

  return (
    <div className="day-itinerary">
      <div className="day-itinerary__endpoint">
        <p className="day-itinerary__endpoint-label">Saída</p>
        <time className="day-itinerary__endpoint-time">
          {day.departureTime.slice(0, 5)}
        </time>
      </div>
      {day.activities.length === 0 && (
        <p className="trip-detail__day-empty">
          Nenhuma atividade programada neste dia.
        </p>
      )}
      {[...groups].map(([shift, items]) => (
        <section
          key={shift}
          className={`day-itinerary__group time-of-day--${shift}`}
          aria-label={TIME_OF_DAY[shift].label}
        >
          <header className="day-itinerary__group-header">
            <h4 className="day-itinerary__group-title">
              {TIME_OF_DAY[shift].label}
            </h4>
            <span className="day-itinerary__group-range">
              {TIME_OF_DAY[shift].range}
            </span>
          </header>
          <ol className="day-itinerary__list trip-schedule__timeline-list">
            {items.map(({ activity, index }) => (
              <li key={activity.id}>
                <article className="day-itinerary__card">
                  <span className="day-itinerary__number">{index + 1}</span>
                  <div>
                    <p className="day-itinerary__time">
                      <time>{activity.startsAt.slice(0, 5)}</time> –{' '}
                      <time dateTime={activity.endsAt}>
                        {activity.endsAt.slice(11, 16)}
                      </time>
                      {activity.endsAt.slice(0, 10) !== day.date &&
                        ' (dia seguinte)'}
                    </p>
                    <h5 className="day-itinerary__name">{activity.name}</h5>
                    <p className="day-itinerary__details">
                      {formatDuration(activity.durationMinutes)}
                    </p>
                    {activity.description && <p>{activity.description}</p>}
                    {activity.locationPending && (
                      <span className="day-itinerary__tag">
                        Localização pendente
                      </span>
                    )}
                  </div>
                </article>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <div className="day-itinerary__endpoint">
        <p className="day-itinerary__endpoint-label">Retorno</p>
        <time className="day-itinerary__endpoint-time">
          {day.returnTime.slice(0, 5)}
        </time>
      </div>
    </div>
  );
}
