/**
 * The last scene: she walks the street with a letter for every door. Each door opens, the letter goes in,
 * and that house wakes up. When the street is lit she walks on, the lights go down, and it starts again.
 */
export interface Round {
  x: number;
  /** 0 on the pavement, 1 at a doorstep. */
  near: number;
  moving: boolean;
  carrying: boolean;
  /** The letter on its way from hand to hand; in runs from her side of the door to the other. */
  parcel: { x: number; y: number; in: number; fade: number } | null;
  /** How far each house has woken, and how far each door stands open. */
  homes: number[];
  doors: number[];
}

const SPEED = 0.62;
/** She stops a little to the left of the door, so it stays in view. */
const REACH = 0.33;
const STAY = 3.3;
const REST = 5;

const ease = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createDelivery(doors: readonly number[]) {
  const round: Round = { x: 0, near: 0, moving: true, carrying: true, parcel: null, homes: doors.map(() => 0), doors: doors.map(() => 0) };
  let started = false;
  let at = -1;
  let wait = 0;
  let rest = 0;
  const done = doors.map(() => false);

  return {
    update(o: { dt: number; on: boolean; still: boolean; left: number; right: number }): Round {
      const seen = doors.map((d) => d > o.left + 0.55 && d < o.right - 0.2);
      if (o.still) {
        // one picture that says it all: a door open, a letter arriving, the street awake
        const i = Math.max(0, seen.indexOf(true));
        round.homes.fill(1);
        round.doors.fill(0);
        round.doors[i] = 1;
        round.x = doors[i] - REACH;
        round.near = 1;
        round.moving = false;
        round.carrying = true;
        round.parcel = null;
        started = false;
        return round;
      }
      if (!o.on) {
        started = false;
        return round;
      }
      if (!started) {
        started = true;
        at = -1;
        rest = 0;
        done.fill(false);
        round.homes.fill(0);
        round.doors.fill(0);
        round.near = 0;
        round.carrying = true;
        round.parcel = null;
        // she is already in the picture, on her way to the first door she can reach
        const first = seen.indexOf(true);
        round.x = first < 0 ? o.left : Math.max(o.left - 0.2, doors[first] - REACH - 1.5);
      }
      doors.forEach((_, i) => {
        const goal = done[i] ? 1 : 0;
        round.homes[i] += Math.sign(goal - round.homes[i]) * Math.min(Math.abs(goal - round.homes[i]), o.dt * 0.55);
      });

      if (at >= 0) {
        wait += o.dt;
        round.moving = false;
        round.near = 1;
        round.doors[at] = ease(0.15, 0.8, wait) * (1 - ease(2.35, 3.0, wait));
        const hand = ease(0.95, 1.6, wait);
        const next = ease(2.5, 3.1, wait);
        round.carrying = wait < 0.95 || wait > 3.1;
        if (wait >= 0.95 && wait < 1.95) round.parcel = { x: round.x + 0.135 + hand * 0.1, y: 0.555 + Math.sin(hand * Math.PI) * 0.03, in: hand * 0.55, fade: 1 - ease(1.75, 1.95, wait) };
        else if (wait >= 2.5 && wait <= 3.1) round.parcel = { x: round.x + 0.03 + next * 0.105, y: 0.4 + next * 0.155, in: 0, fade: ease(2.5, 2.7, wait) };
        else round.parcel = null;
        if (wait > 1.6) done[at] = true;
        if (wait > STAY) {
          round.doors[at] = 0;
          round.parcel = null;
          at = -1;
        }
        return round;
      }

      round.moving = true;
      const before = round.x;
      round.x += o.dt * SPEED;
      // the path bends in towards the next doorstep and out again after it
      let near = 0;
      doors.forEach((d, i) => {
        if (!seen[i]) return;
        const stop = d - REACH;
        const gap = Math.abs(round.x - stop);
        near = Math.max(near, 1 - ease(0, 0.75, gap));
        if (!done[i] && before < stop && round.x >= stop) {
          round.x = stop;
          near = 1;
          at = i;
          wait = 0;
        }
      });
      round.near = near;
      if (round.x > o.right + 0.6) {
        round.x = o.right + 0.6;
        rest += o.dt;
        if (rest > REST) {
          done.fill(false);
          rest = 0;
          round.x = o.left - 0.6;
        }
      }
      return round;
    },
  };
}
