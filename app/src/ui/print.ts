/** Prints a page without leaving the app. */
export function print(html: string) {
  const frame = document.createElement('iframe');
  Object.assign(frame.style, { position: 'fixed', width: '0', height: '0', border: '0' });
  frame.onload = () => { const w = frame.contentWindow!; w.onafterprint = () => frame.remove(); w.focus(); w.print(); };
  frame.srcdoc = html;
  document.body.append(frame);
}
