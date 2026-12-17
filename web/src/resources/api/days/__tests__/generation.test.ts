import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { generateTrip, generateTripDay } from '../services';

vi.hoisted(() => vi.stubEnv('VITE_API_URL', 'http://api.test'));

vi.mock('../../../auth/flow', () => ({
  getIdToken: vi.fn().mockResolvedValue('firebase-id-token'),
}));

const fetchMock = vi.fn();
const response = { revision: 12, days: [], totals: [], alerts: [] };

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

it('gera toda a viagem com a revisão e a autorização atual', async () => {
  fetchMock.mockResolvedValue(Response.json(response));
  const body = { revision: 11 };

  await expect(generateTrip('trip', body)).resolves.toEqual(response);
  expect(fetchMock).toHaveBeenCalledWith(
    'http://api.test/trips/trip/generate',
    expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: 'Bearer firebase-id-token',
      }),
      body: JSON.stringify(body),
    }),
  );
});

it('envia horários e confirmação ao gerar um dia e preserva conflitos da API', async () => {
  const conflict = { revision: 11, dates: ['2027-01-10'] };
  fetchMock.mockResolvedValue(Response.json(conflict, { status: 409 }));
  const body = {
    revision: 11,
    departureTime: '08:00',
    returnTime: '19:00',
    confirmReplacement: true,
  };

  await expect(generateTripDay('trip', 'day', body)).rejects.toMatchObject({
    status: 409,
    body: conflict,
  });
  expect(fetchMock).toHaveBeenCalledWith(
    'http://api.test/trips/trip/days/day/generate',
    expect.objectContaining({ method: 'POST', body: JSON.stringify(body) }),
  );
});
