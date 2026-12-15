import { formatTripPeriod } from '../../../resources/api/trips/tripValidation';

export type CartDayOption = { id: string; date: string };

export function CartDayField({
  days,
  value,
  placeholder,
  onChange,
}: {
  days: CartDayOption[];
  value: string;
  placeholder?: string;
  onChange: (id: string) => void;
}) {
  return (
    <label>
      Dia da visita
      <select
        className="form-control"
        name="dayId"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {days.map(({ id, date }) => (
          <option key={id} value={id}>
            {formatTripPeriod(date, date)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CartDurationField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      Duração da visita (minutos)
      <input
        className="form-control"
        type="number"
        name="durationMinutes"
        min={1}
        max={1440}
        step={1}
        required
        data-initial-focus
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
