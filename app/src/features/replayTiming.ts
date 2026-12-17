// Presentation time only. The source rows contain directions, not flight times.
export const fullReplayMs = 3600;
export const shortReplayMs = 1200;
export const sequenceEndMs = shortReplayMs + 1350;
export const fadeStartMs = sequenceEndMs - 180;
export const openingEnd = 1.18;

const unit = (value: number) => Math.max(0, Math.min(1, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const smooth = (t: number) => t * t * (3 - 2 * t);
export const fadeIn = (t: number, start: number, end: number) => smooth(unit((t - start) / (end - start)));

// Ramp up to a steady speed, then mirror the ramp to arrive at rest.
// Integrating smoothstep avoids a kink in velocity or acceleration at either join.
function glide(t: number, ramp: number) {
  const edge = Math.min(t, 1 - t);
  const u = edge / ramp;
  const distance = edge < ramp ? ramp * u ** 3 * (1 - u / 2) : edge - ramp / 2;
  const fraction = distance / (1 - ramp);
  return t < .5 ? fraction : 1 - fraction;
}

export function replayFrame(position: number, short: boolean, flat: boolean) {
  const progress = unit(position);
  const contactAt = short ? .45 : .36;
  const flashAt = short ? .51 : contactAt;
  const directionsFrom = short ? .66 : .45;
  const incoming = !flat && progress < flashAt;
  const turn = unit((progress - flashAt) / (directionsFrom - flashAt));
  const phase = flat || progress >= directionsFrom ? 'Muon directions' :
    progress < contactAt ? 'Beam approach' : 'Collision';

  // On the short clock, ease into contact and let the two heads meet before the flash.
  const approach = unit(progress / contactAt);
  const distance = short ? 1 - (approach + glide(approach, .1)) / 2 : 1 - .3 * approach - .7 * approach ** 2;
  const trail = short ? 1 - smooth(unit((progress - contactAt) / (flashAt - contactAt))) : 1;
  const impact = unit((progress - flashAt) / .24);
  const glow = short ? 0 : fadeIn(approach, .85, 1);
  // The repeated flash reaches its peak over 96 ms instead of flaring in one frame.
  const pulse = impact < 1 / 3 ? smooth(impact * 3) : smooth((1 - impact) * 1.5);
  const bloom = incoming ? glow : short ? .64 * pulse : 1 - smooth(impact);

  const travel = flat ? progress : unit((progress - directionsFrom) / (1 - directionsFrom));
  // Let the longer opening accelerate out of the flash, then coast to a stop.
  const reveal = flat ? easeOut(travel) : short ? glide(travel, .2) :
    travel ** 2 * (6 - 8 * travel + 3 * travel ** 2);
  const push = flat ? 1 : .9 + .1 * smooth(progress);
  const opacity = short ? fadeIn(progress, 0, .08) * (1 - fadeIn(position * shortReplayMs, fadeStartMs, sequenceEndMs)) : 1;
  const framing = fadeIn(position, .92, openingEnd);
  return {
    progress, phase, turn, travel, reveal, push, opacity, framing,
    beam: { incoming, approach, distance, trail, bloom, impact, flat },
  };
}
