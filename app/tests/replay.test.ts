import { expect, it } from 'vitest';
import { replayFrame, shortReplayMs } from '../src/features/replayTiming';

it('reveals each direction continuously at normal speed without an initial jump', () => {
  for (const hz of [60, 120]) {
    let previous = 0;
    for (let frame = 0; frame <= hz * shortReplayMs / 1000; frame++) {
      const position = frame * 1000 / hz / shortReplayMs;
      const { reveal, turn } = replayFrame(position, true, false);
      if (reveal > 0) expect(turn).toBe(1);
      expect(reveal).toBeGreaterThanOrEqual(previous);
      expect(reveal - previous).toBeLessThan(.052 * 60 / hz);
      previous = reveal;
    }
    expect(previous).toBe(1);
  }
});

it('keeps the flash after contact and limits its largest change at 60 and 120 Hz', () => {
  for (const hz of [60, 120]) {
    let previous = 0, peak = 0;
    for (let frame = 0; frame <= hz; frame++) {
      const ms = frame * 1000 / hz;
      const { beam } = replayFrame(ms / shortReplayMs, true, false);
      if (ms <= 612 || ms >= 900) expect(beam.bloom).toBe(0);
      if (beam.bloom) expect(beam.distance).toBe(0);
      expect(Math.abs(beam.bloom - previous)).toBeLessThan(.17 * 60 / hz);
      peak = Math.max(peak, beam.bloom);
      previous = beam.bloom;
    }
    expect(peak).toBeGreaterThan(.6);
  }
});
