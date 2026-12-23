import type { ValleyQuality } from '@/lib/valley'
import { WALK_DETAIL } from './evoDetail'
import { PRIORITY, poolSize, requestCreature } from './useCreature'

/** As long as a worker needs: these are built ahead of being seen. */
const patience = 30000

/**
 * What the walk opens on, sooner still, while the intro is up: the people by
 * the fire, who take longest, and the rock behind them. Only where there is a
 * worker with nothing to do, the hero's two creatures taking two. It is what
 * a reader who goes straight past the hero would otherwise wait for.
 */
export function prefetchFirst(quality: ValleyQuality): void {
  if (poolSize() < 3) return
  const { people } = WALK_DETAIL[quality]
  void requestCreature('early', people, { patience, priority: PRIORITY.soon })
  void requestCreature('crag', people, { patience, priority: PRIORITY.soon })
}

/**
 * Asks for the long walk's meshes long before the walk is built: the rock
 * of the cave and the people by its fire first, then the herd and the people
 * of the city. They are a few seconds of arithmetic in the workers, and done
 * as soon as the page has finished its own, they are in by the time anybody
 * has scrolled to them — where, asked for when the walk was built, its first
 * people came into the cave seconds after it.
 *
 * Imported dynamically by `Evolution.tsx`, which stays three-free; nothing
 * here is drawn, and the walk's own requests for the same meshes find them
 * waiting in the cache.
 */
export function prefetchWalk(quality: ValleyQuality): void {
  const { people, beasts } = WALK_DETAIL[quality]
  void requestCreature('crag', people, { patience, priority: PRIORITY.soon })
  void requestCreature('early', people, { patience, priority: PRIORITY.soon })
  void requestCreature('mammoth', beasts, { patience, priority: PRIORITY.later })
  void requestCreature('modern', people, { patience, priority: PRIORITY.later })
}
