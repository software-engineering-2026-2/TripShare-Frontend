import { ContentPage } from '../../templates/ContentPage';
import {
  ErrorState,
  LoadingState,
} from '../../components/request-state/RequestState';
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { isUuid, readPage, routes } from '../../routes/paths';
import { USE_MOCKS } from '../../commons/config/env';
import PlaceDetails from './components/PlaceDetails';
import PlaceUnavailable, {
  type SavedActivity,
} from './components/PlaceUnavailable';
import {
  isPlaceRemovedError,
  usePlace,
} from '../../resources/api/places/usePlace';

interface PlaceDetailsLocationState {
  savedActivity?: SavedActivity;
  /** Tela de origem dentro do app, como o dia aberto no roteiro. */
  backTo?: string;
}

export default function PlaceDetailsPage() {
  const { placeId = '' } = useParams();
  const location = useLocation();
  const [search] = useSearchParams();
  const tripId = search.get('tripId');
  const page = readPage(search.get('page'));
  const { savedActivity, backTo } =
    (location.state as PlaceDetailsLocationState | null) ?? {};

  const canLoad = USE_MOCKS ? Boolean(placeId) : isUuid(placeId);
  const query = usePlace(placeId, canLoad);
  const isRemoved = isPlaceRemovedError(query.error);
  const back =
    backTo ??
    (!tripId || !(USE_MOCKS || isUuid(tripId))
      ? routes.trips
      : USE_MOCKS
        ? routes.tripPlaces(tripId, page)
        : routes.trip(tripId));

  return (
    <ContentPage className="place-details-page" wide>
      <Link
        className="form-button button-secondary place-details__back-button"
        to={back}
      >
        Voltar
      </Link>

      {canLoad && query.isLoading && (
        <LoadingState>Carregando local...</LoadingState>
      )}

      {(!canLoad || isRemoved) && (
        <PlaceUnavailable
          savedActivity={savedActivity}
          message={
            canLoad ? undefined : 'O identificador deste local é inválido.'
          }
        />
      )}

      {canLoad && query.isError && !isRemoved && (
        <ErrorState onRetry={() => void query.refetch()}>
          Não foi possível carregar os detalhes deste local.
        </ErrorState>
      )}

      {query.data && !isRemoved && <PlaceDetails place={query.data} />}
    </ContentPage>
  );
}
