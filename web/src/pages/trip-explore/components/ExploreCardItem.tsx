import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import ActionButton from '../../../components/action-button/ActionButton';
import Icon from '../../../components/icon/Icon';
import Modal from '../../../components/modal/Modal';
import PlaceIllustration from '../../../components/place-illustration/PlaceIllustration';
import PlacePhoto from '../../../components/place-photo/PlacePhoto';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { formatDuration } from '../../../resources/api/places/placeDetailsFormat';
import { formatTodayHours } from '../../../resources/api/places/placeFormat';
import {
  isPlaceRemovedError,
  useExternalPlace,
} from '../../../resources/api/places/usePlace';
import type { ExploreCard } from '../../../resources/api/trip-discovery/contract';
import {
  placeTypeLabel,
  suggestedDuration,
} from '../../../resources/api/trip-discovery/placeTypes';
import { useRefreshTripDiscovery } from '../../../resources/api/trip-discovery/queries';
import { addTripCartItem } from '../../../resources/api/trip-discovery/services';
import PlaceDetails from '../../place-details/components/PlaceDetails';
import { cartErrorMessage, getCartConflict } from './planningCartFormat';

export default function ExploreCardItem({
  tripId,
  card,
  day,
  disabled,
  onAdded,
  onSchedule,
}: {
  tripId: string;
  card: ExploreCard;
  /** Dia reservado ao adicionar; sem ele, a geração escolhe. */
  day?: { id: string; label: string };
  disabled: boolean;
  onAdded: (message: string) => void;
  onSchedule: () => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const refresh = useRefreshTripDiscovery(tripId);
  const duration = suggestedDuration(card);
  const add = useMutation({
    mutationFn: () =>
      addTripCartItem(tripId, {
        source: card.source,
        externalId: card.externalId,
        durationMinutes: duration,
        ...(day && { dayId: day.id }),
      }),
    onSuccess: async () => {
      await refresh('explore');
      onAdded(
        `${card.name} entrou no carrinho${day ? `, no ${day.label}` : ''}.`,
      );
    },
    onError: (error) => {
      // O aviso (como lugar repetido) é confirmado no diálogo de inclusão.
      if (getCartConflict(error)) onSchedule();
    },
  });
  const failed = add.isError && !getCartConflict(add.error);
  const hours = card.openingHours.map((period) => ({
    ...period,
    closesNextDay: period.closesAt < period.opensAt,
  }));
  const hoursText =
    hours.length > 0
      ? `${formatTodayHours(hours)}${card.openingHoursEstimated ? ' (estimado)' : ''}`
      : card.openingHoursDisplay || 'Horário não informado';
  const kind =
    placeTypeLabel(card.placeType) ??
    card.categories.find(({ name }) => name)?.name;

  function schedule() {
    setDetailsOpen(false);
    onSchedule();
  }

  return (
    <article className="explore-card">
      <div className="explore-card__media">
        <PlacePhoto
          photo={card.photoUrl ? { url: card.photoUrl, altText: '' } : null}
          className="explore-card__photo"
          fallback={
            <PlaceIllustration
              placeType={card.placeType}
              className="explore-card__photo"
            />
          }
        />
        {kind && <span className="explore-card__kind">{kind}</span>}
      </div>
      <div className="explore-card__content">
        <h3>{card.name}</h3>
        <ul className="explore-card__facts">
          {card.neighborhood && <li>{card.neighborhood}</li>}
          <li>{hoursText}</li>
          <li>Visita de {formatDuration(duration)}</li>
        </ul>
        <button
          className="icon-action explore-card__details"
          type="button"
          aria-label={`Ver detalhes de ${card.name}`}
          onClick={() => setDetailsOpen(true)}
        >
          <Icon name="eye" />
          Ver detalhes
        </button>
        {failed && (
          <p className="explore-card__error" role="alert">
            {cartErrorMessage(
              add.error,
              'Não foi possível adicionar. Tente novamente.',
            )}
          </p>
        )}
        <div className="explore-card__actions">
          {card.alreadyAdded ? (
            <span className="explore-card__added">
              <span aria-hidden="true">✓</span> Na viagem
            </span>
          ) : (
            <ActionButton
              className="form-button button-primary"
              type="button"
              aria-label={`Adicionar ${card.name}`}
              pending={add.isPending}
              disabled={disabled}
              pendingLabel="Adicionando…"
              onClick={() => add.mutate()}
            >
              Adicionar
            </ActionButton>
          )}
          <button
            className="explore-card__schedule"
            type="button"
            aria-label={
              card.alreadyAdded
                ? `Adicionar ${card.name} novamente`
                : `Escolher dia e horário para ${card.name}`
            }
            onClick={schedule}
          >
            {card.alreadyAdded ? 'Repetir' : 'Escolher dia'}
          </button>
        </div>
      </div>
      {detailsOpen && (
        <Modal
          titleId="explore-place-title"
          size="wide"
          onClose={() => setDetailsOpen(false)}
        >
          <h2 id="explore-place-title">Sobre o lugar</h2>
          <ExternalPlaceDetails card={card} />
          <div className="modal__actions">
            <button
              className="form-button button-primary"
              type="button"
              onClick={schedule}
            >
              {card.alreadyAdded ? 'Adicionar novamente' : 'Adicionar à viagem'}
            </button>
          </div>
        </Modal>
      )}
    </article>
  );
}

function ExternalPlaceDetails({ card }: { card: ExploreCard }) {
  const query = useExternalPlace(card.source, card.externalId);

  if (query.isLoading) return <LoadingState>Carregando detalhes…</LoadingState>;
  if (isPlaceRemovedError(query.error))
    return <p role="status">Local indisponível.</p>;
  if (query.isError)
    return (
      <ErrorState onRetry={() => void query.refetch()}>
        Não foi possível carregar os detalhes deste local.
      </ErrorState>
    );
  return query.data && <PlaceDetails compact place={query.data} />;
}
