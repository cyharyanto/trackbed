// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// Fetches the next tiles of a person's own route as soon as the train enters one, long before they can be seen well.

/** Gives ground its follow(x, z). things: what stands on the ground. */
export function followTiles(ground, things) {
  let here = String(ground.tileAt(0, 0));
  let busy = false;
  const fetchAround = (x, z) =>
    Promise.all([ground.around(x, z).then(() => ground.afar(x, z)), things.around(x, z)]);

  ground.follow = (x, z) => {
    const now = String(ground.tileAt(x, z));
    if (now === here || busy) {
      return;
    }
    here = now;
    busy = true;
    fetchAround(x, z)
      .catch(error => console.error(error))
      .finally(() => {
        busy = false;
      });
  };
}
