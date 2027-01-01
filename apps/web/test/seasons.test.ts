import { expect, it } from 'vitest';
import { drawBuilding, drawGround, type Pen } from '../src/map/draw';
import { PALETTES, seasonOf, type Palette } from '../src/scene/colors';
import { clockText, daylight, mix } from '../src/scene/daylight';

it('turns the game month into a season, year after year', () => {
  const year = Array.from({ length: 12 }, (_, month) => seasonOf(month));
  expect(year.join()).toBe(
    'winter,winter,spring,spring,spring,summer,summer,summer,fall,fall,fall,winter',
  );
  expect(seasonOf(12 * 3 + 9)).toBe('fall');
});

/** The colours a drawing fills with. */
function fills(draw: (pen: Pen) => void): string[] {
  const used: string[] = [];
  const pen = new Proxy({} as Pen, {
    get: (_, name) => (style: unknown) => {
      if (name === 'fill') used.push(typeof style === 'string' ? style : '');
      return pen;
    },
  });
  draw(pen);
  return used;
}

it('draws the ground and gardens in the colours of the season', () => {
  const { fall, winter, summer } = PALETTES.light;
  expect(fills((pen) => drawGround(pen, 660, fall))).toEqual(
    expect.arrayContaining([fall.grass, fall.leaves]),
  );
  const template = { kind: 'garden', footprint: { w: 30, h: 40 } } as Parameters<
    typeof drawBuilding
  >[1];
  const plants = (palette: Palette) => fills((pen) => drawBuilding(pen, template, palette)).length;
  expect(plants(winter)).toBeLessThan(plants(summer));
});

it('moves the sun from east to west, and warms and dims the light when it is low', () => {
  expect(daylight(7).sun[0]).toBeGreaterThan(0);
  expect(daylight(12).sun[0]).toBeCloseTo(0);
  expect(daylight(17).sun[0]).toBeLessThan(0);
  expect(daylight(12)).toMatchObject({ sunColor: '#ffffff', skyAmount: 0, ambient: 2 });
  const night = daylight(20);
  expect(night.sun[1]).toBeGreaterThan(0);
  expect(night.sunlight).toBeLessThan(daylight(12).sunlight);
  expect(night.ambient).toBeLessThan(daylight(12).ambient);
  expect(mix('#000000', '#ff8000', 0.5)).toBe('#804000');
  expect([6, 12, 13.5].map(clockText)).toEqual(['6:00 am', '12:00 pm', '1:30 pm']);
});
