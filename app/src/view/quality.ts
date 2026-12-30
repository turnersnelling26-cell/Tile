/** How well a picture is made: light paths per pixel, and whether the grain that is left is smoothed away with Open Image Denoise. With it 32 paths come
 *  closer to 1000 than 200 without it, on the backsplash and the marble shower sample. */
export type Quality = { words: string; samples: number; smooth: boolean };
export const QUALITY = {
  clean: { words: 'Clean, fast', samples: 32, smooth: true }, fine: { words: 'Fine, for showing', samples: 160, smooth: true }, draft: { words: 'Draft', samples: 64, smooth: false }, good: { words: 'Good, not smoothed', samples: 200, smooth: false }, best: { words: 'Best, slow', samples: 1000, smooth: false },
} satisfies Record<string, Quality>;
export type QualityKey = keyof typeof QUALITY;
export const QUALITIES = (Object.keys(QUALITY) as QualityKey[]).map(k => [k, QUALITY[k].words] as const);
