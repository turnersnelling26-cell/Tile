import { PdfButton } from './PdfButtons.tsx';
import { useState } from 'react';
import { newId, type Job } from '../core/job.ts';
import { PAPERS, printHtml, type Paper, type Print } from '../make/paper.ts';
import { print } from './print.ts';

/** The paper in the user's printer, to begin with the usual one for their units. */
export const usePaper = (job: Job) => useState<Paper>(job.units === 'in' ? 'letter' : 'a4');
export const PaperChoice = ({ paper, onChoose }: { paper: Paper; onChoose: (p: Paper) => void }) =>
  <label>Paper <select aria-label="Paper" value={paper} onChange={e => onChoose(e.target.value as Paper)}>{Object.entries(PAPERS).map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}</select></label>;

/** Prints a full-size drawing over as many pages as it takes. `what` tells it apart from others for a screen reader. */
export const PaperButton = ({ plan, what }: { plan: Print; what: string }) =>
  <><button aria-label={`Print ${what} on ${plan.pages} pages`} onClick={() => print(printHtml(plan))}>Print on {plan.pages} {plan.pages === 1 ? 'page' : 'pages'}</button><PdfButton text="PDF" label={`Save ${what} as PDF`} name={newId(plan.title, [])} html={() => printHtml(plan)} /></>;
