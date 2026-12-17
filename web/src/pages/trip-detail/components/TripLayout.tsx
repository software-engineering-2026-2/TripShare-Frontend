import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ErrorState,
  LoadingState,
} from '../../../components/request-state/RequestState';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import type { Trip } from '../../../resources/api/trips/contract';
import { useTrip } from '../../../resources/api/trips/useTrips';
import { isUuid, routes } from '../../../routes/paths';
import { ContentPage } from '../../../templates/ContentPage';
import TripHeader from './TripHeader';
import '../styles.css';

/** Estrutura comum das telas de uma viagem: carrega os dados e o cabeçalho. */
export default function TripLayout({
  section,
  children,
}: {
  section: string;
  children: (trip: Trip) => ReactNode;
}) {
  const { tripId = '' } = useParams();
  const query = useTrip(isUuid(tripId) ? tripId : '');
  const trip = query.data;
  useDocumentTitle(trip && `${section} · ${trip.name}`);

  return (
    <ContentPage className="trip-detail-page" wide>
      {trip ? (
        <>
          <TripHeader trip={trip} />
          {children(trip)}
        </>
      ) : (
        <>
          <Link className="trip-detail__back-link" to={routes.trips}>
            <span aria-hidden="true">←</span> Minhas viagens
          </Link>
          {query.isLoading ? (
            <LoadingState>Carregando viagem…</LoadingState>
          ) : query.isError ? (
            <ErrorState onRetry={() => void query.refetch()}>
              Não foi possível carregar a viagem.
            </ErrorState>
          ) : (
            <p role="status">Esta viagem não está disponível.</p>
          )}
        </>
      )}
    </ContentPage>
  );
}
