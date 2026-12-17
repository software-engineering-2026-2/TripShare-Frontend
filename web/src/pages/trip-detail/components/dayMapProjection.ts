import type { ScheduledActivity } from '../../../resources/api/days/contract';

export function hasMapLocation(
  activity: ScheduledActivity,
): activity is ScheduledActivity & { latitude: number; longitude: number } {
  return (
    !activity.locationPending &&
    typeof activity.latitude === 'number' &&
    typeof activity.longitude === 'number'
  );
}

const TILE_SIZE = 256;
export const MAP_WIDTH = 640;
export const MAP_HEIGHT = 420;

interface Coordinates {
  latitude: number;
  longitude: number;
}

function project({ latitude, longitude }: Coordinates) {
  const radians =
    (Math.max(-85.05112878, Math.min(85.05112878, latitude)) * Math.PI) / 180;
  return {
    x: (longitude + 180) / 360,
    y: (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2,
  };
}

export function fitDayMap(points: Coordinates[], showRoutes: boolean) {
  const anchor = project(points[0]).x;
  const projected = points.map((point) => {
    const { x, y } = project(point);
    return { x: x - Math.round(x - anchor), y };
  });
  const xs = projected.map(({ x }) => x);
  const ys = projected.map(({ y }) => y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const fit = Math.min(
    (MAP_WIDTH - 80) / ((right - left) * TILE_SIZE),
    (MAP_HEIGHT - 80) / ((bottom - top) * TILE_SIZE),
  );
  const detailedZoom = Math.max(1, Math.min(16, Math.floor(Math.log2(fit))));
  const zoom = showRoutes
    ? detailedZoom
    : Math.max(1, Math.min(13, detailedZoom - 2));
  const tileCount = 2 ** zoom;
  const worldSize = tileCount * TILE_SIZE;
  const startX = ((left + right) / 2) * worldSize - MAP_WIDTH / 2;
  const startY = ((top + bottom) / 2) * worldSize - MAP_HEIGHT / 2;
  const tiles = [];

  for (
    let y = Math.max(0, Math.floor(startY / TILE_SIZE));
    y < tileCount && y * TILE_SIZE < startY + MAP_HEIGHT;
    y++
  ) {
    for (
      let x = Math.floor(startX / TILE_SIZE);
      x * TILE_SIZE < startX + MAP_WIDTH;
      x++
    ) {
      const wrappedX = ((x % tileCount) + tileCount) % tileCount;
      tiles.push({
        key: `${zoom}/${x}/${y}`,
        url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png`,
        x: x * TILE_SIZE - startX,
        y: y * TILE_SIZE - startY,
        size: TILE_SIZE,
      });
    }
  }

  return {
    tiles,
    positions: projected.map(({ x, y }) => ({
      x: x * worldSize - startX,
      y: y * worldSize - startY,
    })),
  };
}
