// A table as a file that Excel and other spreadsheets open.
/** One cell. One that starts like a formula would be run by the spreadsheet, so it gets a mark in front. */
const cell = (v: string | number): string => { const text = typeof v === 'number' ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
/** The mark at the start tells Excel that the text is UTF-8. */
export const csv = (rows: (string | number)[][]): string => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
