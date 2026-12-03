export interface RacketSample {
  at: number;
  courtX: number;
  courtY: number;
}

export interface RacketSweep {
  from: RacketSample;
  to: RacketSample;
}

type ContactOffset = (at: number, courtX: number, courtY: number) => { x: number; y: number };

const MAX_CONTACT_STEP_MS = 16;

export function getSweptRacketContact(
  { from, to }: RacketSweep,
  validFrom: number,
  validUntil: number,
  getOffset: ContactOffset,
) {
  const start = Math.max(from.at, validFrom);
  const end = Math.min(to.at, validUntil);
  if (start > end) return null;

  const duration = to.at - from.at;
  const samples = Math.max(1, Math.ceil((end - start) / MAX_CONTACT_STEP_MS));
  // Batched events can share a timestamp. Test their full spatial path at that instant.
  const offsetAt = (at: number, sample: number) => {
    const fraction = duration > 0 ? (at - from.at) / duration : sample / samples;
    return getOffset(at, from.courtX + (to.courtX - from.courtX) * fraction, from.courtY + (to.courtY - from.courtY) * fraction);
  };

  let bestDistance = 1;
  let contactAt: number | null = null;
  let a = offsetAt(start, 0);
  let previousAt = start;
  // Short segments follow the shuttle's curved screen path as both objects move.
  for (let i = 1; i <= samples; i += 1) {
    const at = start + (end - start) * i / samples;
    const b = offsetAt(at, i);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const nearest = lengthSquared ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lengthSquared)) : 0;
    const distance = Math.hypot(a.x + nearest * dx, a.y + nearest * dy);
    if (distance < bestDistance || (distance === bestDistance && contactAt === null)) {
      bestDistance = distance;
      contactAt = previousAt + (at - previousAt) * nearest;
    }
    a = b;
    previousAt = at;
  }
  return contactAt === null ? null : { at: contactAt, quality: 1 - bestDistance };
}
