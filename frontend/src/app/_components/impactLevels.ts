export const IMPACT_LEVELS = [
  { minimum: 2500, key: 'city', sentence: 'وجبة حُفظت اليوم، بأثرٍ رمزي يضاهي مدينة صغيرة.' },
  { minimum: 250, key: 'village', sentence: 'وجبة حُفظت اليوم، بأثرٍ رمزي يضاهي قرية صغيرة.' },
  { minimum: 50, key: 'building', sentence: 'وجبة حُفظت اليوم، بأثرٍ رمزي يضاهي مبنى سكنياً.' },
  { minimum: 1, key: 'house', sentence: 'وجبة حُفظت اليوم، وأثرٌ رمزي يبدأ من بيت.' },
] as const;

export type ImpactScene = (typeof IMPACT_LEVELS)[number]['key'] | 'landscape';

export function getImpactScene(meals: number): ImpactScene {
  return IMPACT_LEVELS.find((level) => meals >= level.minimum)?.key ?? 'landscape';
}

export function getImpactSentence(meals: number): string {
  return IMPACT_LEVELS.find((level) => meals >= level.minimum)?.sentence ?? 'كل أثرٍ يبدأ بلقمة.';
}
