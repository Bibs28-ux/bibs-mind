// Calendar files (.ics), so iOS reminds even when the app is closed.
export const icsText = s => String(s).replace(/[\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
export const icsDate = s => s.replace(/-/g, '');
export const icsStamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

/** events: ready-made VEVENT blocks. */
export function openIcsFile(events, filename) {
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bibs mind//Bibs mind//RO', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
  // On iPhone, opening a calendar file shows "Add to Calendar"; on a computer it downloads.
  const a = Object.assign(document.createElement('a'), { href: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(body), download: filename });
  if (/iPhone|iPad/.test(navigator.userAgent)) a.removeAttribute('download');
  a.click();
}
