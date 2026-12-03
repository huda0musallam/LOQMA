import { describe, expect, it } from 'vitest';
import { getImpactScene, getImpactSentence } from './impactLevels';

describe('impact scale', () => {
  it.each([
    [0, 'landscape'],
    [1, 'house'],
    [49, 'house'],
    [50, 'building'],
    [249, 'building'],
    [250, 'village'],
    [2499, 'village'],
    [2500, 'city'],
  ] as const)('maps %i confirmed meals to %s', (meals, expected) => {
    expect(getImpactScene(meals)).toBe(expected);
  });

  it('uses one symbolic Arabic sentence for the empty landscape', () => {
    expect(getImpactSentence(0)).toBe('كل أثرٍ يبدأ بلقمة.');
  });
});
