import type { BuilderSlot } from '@gingerbread/domain';

export function BuilderPortrait({ slot }: { slot: BuilderSlot }) {
  return <span className="baker" data-seat={slot} aria-hidden="true" />;
}
