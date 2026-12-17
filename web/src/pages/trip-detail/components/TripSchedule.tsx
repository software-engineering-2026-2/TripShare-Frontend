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
import {
  tripDiscoveryKeys,
  useTripCart,
} from '../../../resources/api/trip-discovery/queries';
import { formatDuration } from '../../../resources/api/trips/itinerary';
import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';
import { ApiError } from '../../../resources/client/http';
import DayView from './DayView';
import DayWarnings from './DayWarnings';
import GenerateItineraryDialog from './GenerateItineraryDialog';
import { buildRouteLegs, formatDistance, sumLegs } from './routeEstimate';
import {
  formatLongDay,
  formatShortDay,
  ITINERARY_TITLE_ID,
} from './showItinerary';
import TripDayEditor from './TripDayEditor';
import '../schedule.css';

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export default function TripSchedule({ tripId }: { tripId: string }) {
  const [selectedId, setSelectedId] = useState('');
  const [generating, setGenerating] = useState<TripDayResponse | null>(null);
  const query = useTripDays(tripId);
  const days = query.data?.days ?? [];
  const activeId = days.find(({ id }) => id === selectedId)?.id ?? days[0]?.id;

  return (
    <section className="trip-roteiro" aria-labelledby={ITINERARY_TITLE_ID}>
      <header className="trip-roteiro__header">
        <div>
          <p className="trip-roteiro__eyebrow">Seu roteiro</p>
          <h2
            className="trip-roteiro__title"
            id={ITINERARY_TITLE_ID}
            tabIndex={-1}
          >
            Roteiro da viagem
          </h2>
        </div>
        <a className="trip-roteiro__planner-link" href="#trip-planner">
          Montar ou gerar roteiro
          <span aria-hidden="true"> ↓</span>
        </a>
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
      {activeId && (
        <>
          <nav className="trip-roteiro__days" aria-label="Dias da viagem">
            {days.map(({ id, date, activityCount }, index) => (
              <button
                key={id}
                className="trip-roteiro__day"
                type="button"
                aria-pressed={id === activeId}
                onClick={() => setSelectedId(id)}
              >
                <span className="trip-roteiro__day-number">
                  Dia {index + 1}
                </span>
                <span className="trip-roteiro__day-date">
                  {formatShortDay(date)}
                </span>
                <span className="trip-roteiro__day-count">
                  {activityCount === 0
                    ? 'Sem visitas'
                    : plural(activityCount, 'visita', 'visitas')}
                </span>
              </button>
            ))}
          </nav>
          <SelectedDay
            key={activeId}
            tripId={tripId}
            dayId={activeId}
            days={days}
            onGenerate={setGenerating}
          />
        </>
      )}
      {generating && (
        <GenerateItineraryDialog
          tripId={tripId}
          revision={generating.revision}
          day={generating.day}
          onClose={() => setGenerating(null)}
        />
      )}
    </section>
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
  const cart = useTripCart(tripId);
  const [editing, setEditing] = useState<{
    source: TripDayResponse;
    notice?: string;
  } | null>(null);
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
          <DayStats day={day} />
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
        <div className="trip-roteiro__empty">
          <p className="trip-roteiro__empty-title">
            Nenhuma visita neste dia ainda.
          </p>
          <p>
            {dayItems > 0
              ? `${plural(dayItems, 'item do carrinho está reservado', 'itens do carrinho estão reservados')} para este dia. Gere o roteiro para organizá-los.`
              : globalItems > 0
                ? 'Seu carrinho tem atrações esperando. Gere o roteiro da viagem para distribuí-las entre os dias.'
                : 'Escolha atrações ou peça um roteiro surpresa no planejamento, logo abaixo.'}
          </p>
          <div className="trip-schedule__actions">
            {dayItems > 0 ? (
              <button
                className="form-button button-primary"
                type="button"
                onClick={() => onGenerate(query.data)}
              >
                Gerar roteiro deste dia
              </button>
            ) : (
              <a
                className="form-button button-primary"
                href={globalItems > 0 ? '#trip-generate' : '#trip-planner'}
              >
                {globalItems > 0
                  ? 'Ir para Gerar o roteiro'
                  : 'Começar a planejar'}
              </a>
            )}
            <button
              className="form-button button-secondary"
              type="button"
              onClick={() => setEditing({ source: query.data })}
            >
              Adicionar visitas manualmente
            </button>
          </div>
        </div>
      ) : (
        <>
          <DayWarnings warnings={day.warnings} days={days} />
          <DayView
            day={day}
            tripId={tripId}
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
            Limpar atividades
          </ActionButton>
        )}
      </div>
    </Modal>
  );
}
