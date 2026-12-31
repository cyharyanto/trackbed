// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Finds places beside the line for things that run along it: fences, poles and roads.

export const longestOf = track => [...track].sort((a, b) => b.length - a.length)[0];

/** Places every few metres along a track, with the direction to its right: [x, z, rx, rz]. */
export function placesAlong(points, every) {
  const places = [];
  let left = 0;
  for (let i = 3; i < points.length; i += 3) {
    const [ax, , az, bx, , bz] = points.slice(i - 3, i + 3);
    const long = Math.hypot(bx - ax, bz - az);
    for (; left < long; left += every) {
      const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
      places.push([ax + dx * left, az + dz * left, -dz, dx]);
    }
    left -= long;
  }
  return places;
}

/** Whether a thing has room so far from every track, clear of stations, bridges and tunnels, and so many metres from the roads across. */
export function hasRoom(land, x, z, away, fromRoad = 5) {
  const near = land.nearest(x, z);
  return (
    near.distance > away - 0.6 &&
    !near.kind &&
    !land.isWet(x, z) &&
    land.level.every(p => {
      const [dx, dz] = [x - p.x, z - p.z];
      return (
        Math.abs(dx * p.ux + dz * p.uz) > p.long + 3 || Math.abs(dz * p.ux - dx * p.uz) > p.wide + 3
      );
    }) &&
    land.features
      .filter(f => f.type.endsWith('crossing'))
      .every(f => f.points.every(p => Math.hypot(p[0] - x, p[2] - z) > away + fromRoad))
  );
}
