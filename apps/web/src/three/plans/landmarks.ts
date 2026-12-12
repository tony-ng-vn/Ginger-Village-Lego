import { streetFront } from './street';
import { Parts, type Model } from './parts';
import { beacon, clock, keep, lanterns, mesa, mill } from './towers';
import { bloom, cake, hive, mushroom, oak, tea } from './sweet';
import { balloon, boat, express, globe, music, stars } from './journeys';
import { dragon, moon } from './myths';

const designs: Record<string, (model: Model) => void> = {
  beacon,
  mill,
  mushroom,
  hive,
  hoian: lanterns,
  express,
  stars,
  clock,
  oak,
  boat,
  tea,
  cake,
  keep,
  balloon,
  music,
  globe,
  mesa,
  bloom,
  dragon,
  moon,
};

export function makeLandmark(id: string, stage = 3) {
  const model: Model = { fixed: new Parts(), moving: new Parts(), glass: new Parts(), pivot: [0, 0, 0] };
  streetFront(model.fixed, id, stage >= 2);
  if (stage === 3) designs[id]!(model);
  return {
    fixed: model.fixed.finish(),
    moving: model.moving.finish(),
    glass: model.glass.finish(),
    motion: model.motion,
    pivot: model.pivot,
  };
}
