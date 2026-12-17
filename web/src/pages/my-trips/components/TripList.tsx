import { routes } from '../../../routes/paths';
import { Link } from 'react-router-dom';
import type { Trip } from '../../../resources/api/trips/contract';
import { getTripStatus } from '../../../resources/api/trips/tripStatus';
import {
  formatDayCount,
  formatTripPeriod,
} from '../../../resources/api/trips/tripValidation';

const regionNames = new Intl.DisplayNames('pt-BR', { type: 'region' });

/** "BR" vira "Brasil"; um código desconhecido aparece como veio. */
function countryName(code: string) {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

interface TripListProps {
  trips: Trip[];
  onNewTrip: () => void;
  onEditTrip: (trip: Trip) => void;
  onDeleteTrip: (trip: Trip) => void;
}

export default function TripList({
  trips,
  onNewTrip,
  onEditTrip,
  onDeleteTrip,
}: TripListProps) {
  if (trips.length === 0) {
    return (
      <div className="trip-list__empty">
        <p className="trip-list__empty-title">Você ainda não tem viagens</p>
        <p className="trip-list__empty-text">
          Crie a primeira para começar a montar seu roteiro.
        </p>
        <button
          className="form-button button-primary"
          type="button"
          onClick={onNewTrip}
        >
          Criar nova viagem
        </button>
      </div>
    );
  }

  return (
    <ul className="trip-list">
      {trips.map((trip) => {
        const status = getTripStatus(trip.startDate, trip.endDate);
        return (
          <li className="trip-card card-surface" key={trip.id}>
            <div className="trip-card__destination">
              <span
                className={`trip-card__status trip-card__status--${status.kind}`}
              >
                {status.label}
              </span>
              <strong>{trip.destination?.name ?? 'Destino a definir'}</strong>
              {trip.destination && (
                <span>{countryName(trip.destination.countryCode)}</span>
              )}
              <svg viewBox="0 0 280 100" fill="none" aria-hidden="true">
                <path
                  d="M-10 84C80-40 110 160 200 50S260 14 300 20"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray="6 8"
                />
                <circle cx="200" cy="50" r="8" fill="currentColor" />
              </svg>
            </div>
            <div className="trip-card__body">
              <h3 className="trip-card__title">
                {/* O link cobre o card todo (ver .trip-card__link::after). */}
                <Link className="trip-card__link" to={routes.trip(trip.id)}>
                  {trip.name}
                </Link>
              </h3>
              <div className="trip-card__period">
                <p className="trip-card__info">
                  {formatTripPeriod(trip.startDate, trip.endDate)}
                </p>
                <span className="trip-card__duration">
                  {formatDayCount(trip.durationDays)}
                </span>
              </div>
              {trip.origin && (
                <p className="trip-card__info">Saindo de {trip.origin}</p>
              )}
              <div className="trip-card__footer">
                <span className="trip-card__open" aria-hidden="true">
                  Abrir roteiro →
                </span>
                <div className="trip-card__actions">
                  <button
                    className="form-button button-secondary trip-card__edit-button"
                    type="button"
                    aria-label={`Editar viagem ${trip.name}`}
                    onClick={() => onEditTrip(trip)}
                  >
                    Editar
                  </button>
                  <button
                    className="form-button button-secondary trip-card__delete-button"
                    type="button"
                    aria-label={`Excluir viagem ${trip.name}`}
                    onClick={() => onDeleteTrip(trip)}
                  >
                    Excluir
                  </button>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
