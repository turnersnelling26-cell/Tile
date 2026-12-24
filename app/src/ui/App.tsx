import { useState } from 'react';
import type { Units } from '../core/units.ts';
import { Editor } from './Editor.tsx';
import type { Opened } from './files.ts';
import { RatingView } from './RatingView.tsx';
import { Start } from './Start.tsx';

export function App() {
  const [open, setOpen] = useState<Opened | null>(null), [rating, setRating] = useState<Units | null>(null);
  if (rating) return <RatingView units={rating} onClose={() => setRating(null)} />;
  return open ? <Editor opened={open} onClose={() => setOpen(null)} /> : <Start onOpen={setOpen} onRate={setRating} />;
}
