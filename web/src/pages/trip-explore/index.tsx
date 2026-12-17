import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTripDays } from '../../resources/api/days/queries';
import { useTripCart } from '../../resources/api/trip-discovery/queries';
import type { ExploreCard } from '../../resources/api/trip-discovery/contract';
import type { Trip } from '../../resources/api/trips/contract';
import { routes } from '../../routes/paths';
import EditTripDialog from '../trip-detail/components/EditTripDialog';
import TripLayout from '../trip-detail/components/TripLayout';
import AddCartItemDialog from './components/AddCartItemDialog';
import CartDock from './components/CartDock';
import ExplorePanel, { type DayChoice } from './components/ExplorePanel';
import './styles.css';

export default function TripExplorePage() {
  return (
    <TripLayout section="Explorar atrações">
      {(trip) => <ExploreWorkspace key={trip.id} trip={trip} />}
    </TripLayout>
  );
}

function ExploreWorkspace({ trip }: { trip: Trip }) {
  const navigate = useNavigate();
  const dayQuery = useTripDays(trip.id);
  const days = dayQuery.data?.days ?? [];
  const [notice, setNotice] = useState('');
  const cart = useTripCart(trip.id);
  const [scheduling, setScheduling] = useState<{
    place: ExploreCard;
    choice: DayChoice;
  }>();
  const [editingTrip, setEditingTrip] = useState(false);

  function viewItinerary(firstDayId?: string) {
    const index = days.findIndex(({ id }) => id === firstDayId);
    void navigate(routes.trip(trip.id, index + 1), {
      state: { showItinerary: true },
    });
  }

  return (
    <div className="explore-layout">
      <ExplorePanel
        tripId={trip.id}
        hasDestination={Boolean(trip.destination)}
        days={days}
        cart={cart.data}
        loadingDays={dayQuery.isLoading || cart.isLoading}
        onAdded={setNotice}
        onSchedule={(place, choice) => {
          setNotice('');
          setScheduling({ place, choice });
        }}
        onChooseDestination={() => setEditingTrip(true)}
      />
      <CartDock
        tripId={trip.id}
        destination={trip.destination}
        notice={notice}
        onNotice={setNotice}
        onViewItinerary={viewItinerary}
      />
      {scheduling && (
        <AddCartItemDialog
          tripId={trip.id}
          place={scheduling.place}
          days={scheduling.choice.days}
          initialDayId={scheduling.choice.dayId}
          anyDay={scheduling.choice.anyDay}
          onClose={() => setScheduling(undefined)}
          onSaved={(message) => {
            setScheduling(undefined);
            setNotice(message);
          }}
        />
      )}
      {editingTrip && (
        <EditTripDialog trip={trip} onClose={() => setEditingTrip(false)} />
      )}
    </div>
  );
}
