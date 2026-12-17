import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import JourneyArt from '../../../components/journey-art/JourneyArt';
import { useTripItineraries } from '../../../resources/api/itineraries/queries';
import { useTripCart } from '../../../resources/api/trip-discovery/queries';
import type { Trip } from '../../../resources/api/trips/contract';
import { getTripStatus } from '../../../resources/api/trips/tripStatus';
import {
  formatDayCount,
  formatTripPeriod,
} from '../../../resources/api/trips/tripValidation';
import { routes } from '../../../routes/paths';
import EditTripDialog from './EditTripDialog';
import { formatStopPeriod } from './tripStops';
import '../trip-header.css';

/** Identifica a viagem e alterna entre ver o roteiro e escolher atrações. */
export default function TripHeader({ trip }: { trip: Trip }) {
  const [editing, setEditing] = useState(false);
  const cart = useTripCart(trip.id);
  const stops = useTripItineraries(trip.id).data?.content ?? [];
  const count = cart.data?.unallocatedCount ?? 0;
  const status = getTripStatus(trip.startDate, trip.endDate);

  return (
    <header className="trip-header">
      <JourneyArt className="trip-header__art" />
      <div className="trip-header__top">
        <Link className="trip-header__back" to={routes.trips}>
          <span aria-hidden="true">←</span> Minhas viagens
        </Link>
        <button
          className="trip-header__edit"
          type="button"
          onClick={() => setEditing(true)}
        >
          Editar viagem
        </button>
      </div>
      <div className="trip-header__identity">
        <h1>{trip.name}</h1>
        <ul className="trip-header__facts" aria-label="Dados da viagem">
          <li>{trip.destination?.name ?? 'Destino a definir'}</li>
          <li>{formatTripPeriod(trip.startDate, trip.endDate)}</li>
          <li>{formatDayCount(trip.durationDays)}</li>
          {trip.origin && <li>Saindo de {trip.origin}</li>}
        </ul>
        {stops.length > 0 && (
          <div className="trip-header__stops">
            <span id="trip-header-stops">Paradas</span>
            <ul aria-labelledby="trip-header-stops">
              {stops.map((stop) => (
                <li key={stop.id}>
                  {stop.destinationId ? (
                    <Link to={routes.tripStopPlaces(trip.id, stop.id)}>
                      {stop.name} · {formatStopPeriod(stop)}
                    </Link>
                  ) : (
                    <span>
                      {stop.name} · {formatStopPeriod(stop)} · sem destino
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="trip-header__status">{status.label}</p>
      </div>
      <nav className="trip-header__tabs" aria-label="Áreas da viagem">
        <NavLink to={routes.trip(trip.id)} end>
          Roteiro
        </NavLink>
        <NavLink to={routes.tripPlaces(trip.id)}>
          Explorar atrações
          {count > 0 && (
            <span className="trip-header__count">
              {count}
              <span className="sr-only"> no carrinho</span>
            </span>
          )}
        </NavLink>
      </nav>
      {editing && (
        <EditTripDialog trip={trip} onClose={() => setEditing(false)} />
      )}
    </header>
  );
}
