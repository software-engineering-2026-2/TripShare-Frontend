import { USE_MOCKS } from '../../commons/config/env';
import DemoTripPage from './components/DemoTripPage';
import TripLayout from './components/TripLayout';
import TripSchedule from './components/TripSchedule';
import './styles.css';
import './roteiro.css';

export default function TripDetailPage() {
  if (USE_MOCKS) return <DemoTripPage />;

  return (
    <TripLayout section="Roteiro">
      {(trip) => (
        <TripSchedule
          key={trip.id}
          tripId={trip.id}
          destination={trip.destination}
        />
      )}
    </TripLayout>
  );
}
