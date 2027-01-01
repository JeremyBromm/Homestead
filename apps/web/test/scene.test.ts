import {
  applyAction,
  createRng,
  createSampleGame,
  type Action,
  type GameState,
} from '@homestead/sim';
import { describe, expect, it } from 'vitest';
import { roofColor } from '../src/scene/colors';
import { sceneItems } from '../src/scene/model';

const act = (game: GameState, action: Action) => {
  const result = applyAction(game, action, createRng(1));
  if (!result.ok) throw new Error(result.reason);
  return result.state;
};

describe('sceneItems', () => {
  const empty = { ...createSampleGame(1), items: [], mode: 'plan' as const };
  // A barn is 60 × 40 ft.
  const placed = act(empty, { type: 'place', templateId: 'barn', x: 100, y: 200 });
  const itemId = placed.items[0]!.id;

  it('puts an item at the centre of its footprint', () => {
    expect(sceneItems(placed)).toMatchObject([
      {
        id: itemId,
        centre: { x: 130, y: 220 },
        rotation: 0,
        bounds: { x: 100, y: 200, w: 60, h: 40 },
      },
    ]);
  });

  it('turns an item about its centre', () => {
    const [item] = sceneItems(act(placed, { type: 'rotate', itemId }));
    expect(item).toMatchObject({
      centre: { x: 130, y: 220 },
      rotation: 90,
      bounds: { x: 110, y: 190, w: 40, h: 60 },
    });
    expect(item!.template.footprint).toEqual({ w: 60, h: 40 });
  });

  it('keeps the order things were built, and finds your own designs', () => {
    const designed = act(placed, {
      type: 'designBuilding',
      name: 'Mine',
      kind: 'house',
      stories: 2,
      width: 40,
      depth: 30,
      finishBps: 10_000,
      roofColor: '#123456',
    });
    const game = act(designed, {
      type: 'place',
      templateId: designed.customTemplates[0]!.id,
      x: 0,
      y: 0,
    });
    const [barn, mine] = sceneItems(game);
    expect(barn!.template.id).toBe('barn');
    expect(mine!.template.name).toBe('Mine');
    expect(roofColor('house', mine!.template.design)).toBe('#123456');
    expect(roofColor('barn', barn!.template.design)).toBe('#b23a2e');
  });
});
