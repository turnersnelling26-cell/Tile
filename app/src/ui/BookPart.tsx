import { useMemo, useState } from 'react';
import type { Job } from '../core/job.ts';
import { newId } from '../core/job.ts';
import { approvedBy, bookHtml, READERS, type Reader } from '../share/book.ts';
import { stamped } from '../share/stamp.ts';
import { useCatalog } from './catalog.ts';
import { PdfButton, useAtHome } from './PdfButtons.tsx';
import { FILE, useSpeech } from './SpeechChoice.tsx';
import { todayWords } from './today.ts';

const FOR: Record<Reader, string> = { complete: 'Everything, for yourself: with costs and notes', client: 'Picture, design, drawings with sizes, materials and the price. No costs of yours', installer: 'Drawings with sizes, order of setting, cuts and materials. No prices', buyer: 'The bill of materials, with what you entered as prices' };

/** The whole job as one PDF, in a copy for whoever gets it. */
export function BookPart({ job, first }: { job: Job; /** The copy that is chosen to begin with. */ first: Reader }) {
  const home = useAtHome(), { catalog, problem } = useCatalog(), [reader, setReader] = useState(first), { say, speech } = useSpeech(job), yes = useMemo(() => approvedBy(job), [job]), crew = reader === 'installer';
  if (!home) return null;
  return <div className="book actions" role="group" aria-label="The whole job as one book">
    <label>Book of the job <select aria-label="Whose copy" value={reader} onChange={e => setReader(e.target.value as Reader)}>{(Object.keys(READERS) as Reader[]).map(r => <option key={r} value={r}>{READERS[r]}</option>)}</select></label>
    <PdfButton text="Save the book as PDF" name={`${newId(job.name, [])}-book${reader === 'complete' ? '' : `-${reader}`}${crew ? FILE[speech] : ''}`} disabled={!catalog || !job.layers.length} html={() => { const html = bookHtml(job, todayWords(), { catalog: catalog!, reader }); return stamped(crew ? say(html) : html, job, todayWords()); }} />
    <span className="why">{FOR[reader]}.{yes ? '' : ' Every page says “draft, not approved” until the client has approved the design.'}{problem ? ` The catalog could not be read. ${problem}` : ''}</span>
  </div>;
}
