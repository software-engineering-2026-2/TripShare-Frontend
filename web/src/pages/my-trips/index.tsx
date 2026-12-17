import { useIsMutating } from '@tanstack/react-query';
import { tripQueryKeys } from '../../resources/api/trips/tripQueryKeys';
import Modal from '../../components/modal/Modal';
import { ContentPage, PageHeader } from '../../templates/ContentPage';
import {
  ErrorState,
  LoadingState,
} from '../../components/request-state/RequestState';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { routes } from '../../routes/paths';
import { destinationSaveKey } from '../../resources/api/destinations/queries';
import DeleteTripDialog from './components/DeleteTripDialog';
import TripForm from './components/TripForm';
import TripList from './components/TripList';
import {
  useTripActions,
  useTripDeletionPreview,
  useTrips,
} from '../../resources/api/trips/useTrips';
import type {
  CreateTripInput,
  Trip,
  UpdateTripInput,
} from '../../resources/api/trips/contract';
import './styles.css';
import JourneyArt from '../../components/journey-art/JourneyArt';

export default function MyTripsPage() {
  const navigate = useNavigate();
  useDocumentTitle('Minhas viagens');
  const [page, setPage] = useState(0);
  const { data: tripsPage, isLoading, isError, refetch } = useTrips(page);
  const tripsActions = useTripActions();
  const isSavingTrip = useIsMutating({ mutationKey: tripQueryKeys.save }) > 0;
  const isSavingDestination =
    useIsMutating({ mutationKey: destinationSaveKey }) > 0;
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [deletingTrip, setDeletingTrip] = useState<Trip | null>(null);
  const [previewPage, setPreviewPage] = useState(0);
  const deletionPreview = useTripDeletionPreview(deletingTrip?.id, previewPage);

  function openDeleteDialog(trip: Trip) {
    setPreviewPage(0);
    setDeletingTrip(trip);
  }

  async function handleCreateTrip(input: CreateTripInput) {
    const trip = await tripsActions.create(input);
    setIsFormOpen(false);
    void navigate(routes.trip(trip.id));
  }

  async function handleUpdateTrip(input: UpdateTripInput) {
    if (!editingTrip) return;
    await tripsActions.update(editingTrip.id, input);
    closeForm();
  }

  function openNewTripForm() {
    setEditingTrip(null);
    setIsFormOpen(true);
  }

  function openEditTripForm(trip: Trip) {
    setEditingTrip(trip);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingTrip(null);
  }

  async function handleDeleteTrip() {
    if (!deletingTrip) return;
    await tripsActions.remove(deletingTrip.id);
    setDeletingTrip(null);
    if (tripsPage?.last && tripsPage.content.length === 1 && page > 0) {
      setPage(page - 1);
    }
  }

  return (
    <ContentPage className="my-trips-page" wide>
      <div className="my-trips__hero">
        <PageHeader
          title="Minhas Viagens"
          description="Tire os planos do papel. Seu próximo roteiro começa por aqui."
          action={
            <button
              className="form-button button-primary"
              type="button"
              onClick={openNewTripForm}
            >
              <span aria-hidden="true">+</span> Nova viagem
            </button>
          }
        />
        <JourneyArt className="my-trips__art" />
      </div>

      <div className="my-trips__collection-heading">
        <h2>Seus planos de viagem</h2>
        {tripsPage && (
          <span>
            {tripsPage.totalElements}{' '}
            {tripsPage.totalElements === 1 ? 'viagem' : 'viagens'}
          </span>
        )}
      </div>

      {isLoading && <LoadingState>Carregando viagens...</LoadingState>}
      {isError && (
        <ErrorState onRetry={() => void refetch()}>
          Não foi possível carregar suas viagens.
        </ErrorState>
      )}

      {tripsPage && (page === 0 || tripsPage.content.length > 0) && (
        <TripList
          trips={tripsPage.content}
          onNewTrip={openNewTripForm}
          onEditTrip={openEditTripForm}
          onDeleteTrip={openDeleteDialog}
        />
      )}

      {tripsPage && (page > 0 || !tripsPage.last) && (
        <nav className="my-trips__pagination" aria-label="Paginação de viagens">
          <button
            className="form-button button-secondary"
            type="button"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Anterior
          </button>
          <span aria-live="polite">
            {tripsPage.content.length
              ? `Página ${page + 1} de ${tripsPage.totalPages}`
              : 'Página sem viagens'}
          </span>
          <button
            className="form-button button-secondary"
            type="button"
            disabled={tripsPage.last}
            onClick={() => setPage(page + 1)}
          >
            Próxima
          </button>
        </nav>
      )}

      {isFormOpen && (
        <Modal
          titleId="trip-form-title"
          onClose={closeForm}
          allowClose={!isSavingTrip && !isSavingDestination}
        >
          <h2 className="my-trips__modal-title" id="trip-form-title">
            {editingTrip ? 'Editar viagem' : 'Criar nova viagem'}
          </h2>
          <TripForm
            key={editingTrip?.id ?? 'new'}
            {...(editingTrip
              ? { trip: editingTrip, onSubmit: handleUpdateTrip }
              : { onSubmit: handleCreateTrip })}
          />
        </Modal>
      )}

      {deletingTrip && (
        <DeleteTripDialog
          key={deletingTrip.id}
          trip={deletingTrip}
          preview={deletionPreview.data}
          isLoadingPreview={
            deletionPreview.isPending || deletionPreview.isFetching
          }
          previewError={deletionPreview.error}
          onRetryPreview={() => deletionPreview.refetch()}
          onPageChange={setPreviewPage}
          onConfirm={handleDeleteTrip}
          onCancel={() => setDeletingTrip(null)}
        />
      )}
    </ContentPage>
  );
}
