import { planById, type PublicHouse } from '@gingerbread/domain';
import { cottage, displayBricks, landmarkStage, planForRoom } from './housePlans';

type Shape = Pick<PublicHouse, 'picturePlan' | 'placedBricks'>;

export function publicPlan(house: Shape) {
  if (house.picturePlan) return planById(house.picturePlan) ?? cottage;
  return planForRoom(house.placedBricks);
}

export function publicModel(house: Shape) {
  const plan = publicPlan(house);
  // A picture book stores the actual build. Its page numbers only identify turns.
  if (house.picturePlan) return { plan, bricks: house.placedBricks, stage: 0 };
  return {
    plan,
    bricks: displayBricks(plan, house.placedBricks),
    stage: plan === cottage ? 0 : landmarkStage(house.placedBricks),
  };
}
