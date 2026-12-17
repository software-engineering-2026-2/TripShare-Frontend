import { useIsMutating } from '@tanstack/react-query';
import Modal from '../../../components/modal/Modal';
import { destinationSaveKey } from '../../../resources/api/destinations/queries';
import type { Trip } from '../../../resources/api/trips/contract';
import { tripQueryKeys } from '../../../resources/api/trips/tripQueryKeys';
import { useTripActions } from '../../../resources/api/trips/useTrips';
import TripForm from '../../my-trips/components/TripForm';
import TripItineraries from './TripItineraries';
import '../../my-trips/styles.css';

/** Dados da viagem e paradas, editados sem sair da página. */
export default function EditTripDialog({
  trip,
  onClose,
}: {
  trip: Trip;
  onClose: () => void;
}) {
  const { update } = useTripActions();
  const savingTrip = useIsMutating({ mutationKey: tripQueryKeys.save }) > 0;
  const savingDestination =
    useIsMutating({ mutationKey: destinationSaveKey }) > 0;

  return (
    <Modal
      titleId="edit-trip-title"
      onClose={onClose}
      allowClose={!savingTrip && !savingDestination}
    >
      <h2 id="edit-trip-title">Editar viagem</h2>
      <TripForm
        trip={trip}
        onSubmit={async (input) => {
          await update(trip.id, input);
          onClose();
        }}
      >
        <TripItineraries
          tripId={trip.id}
          startDate={trip.startDate}
          endDate={trip.endDate}
        />
      </TripForm>
    </Modal>
  );
}
