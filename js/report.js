// The before-and-after chart, and saving files to the device.
import { FIRST, LAST, isBlack, noteLabel } from './tuning.js';

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Draws both sets of readings (key -> cents) as an SVG on white, for screen, print and image.
export function chart({ before, after, title, words }) {
  const W = 960;
  const H = 420;
  const box = { x: 56, y: 64, w: W - 76, h: 300 };
  const all = [...Object.values(before), ...Object.values(after)];
  const limit = [10, 20, 50, 100, 200, 400].find((l) => all.every((c) => Math.abs(c) <= l)) ?? 400;
  const x = (m) => box.x + ((m - FIRST + 0.5) / (LAST - FIRST + 1)) * box.w;
  const y = (c) => box.y + box.h / 2 - (c / limit) * (box.h / 2);
  const parts = [];

  for (let m = FIRST; m <= LAST; m++) {
    if (isBlack(m)) parts.push(`<rect x="${x(m) - 4.8}" y="${box.y}" width="9.6" height="${box.h}" fill="#f3f1ec"/>`);
    if (m % 12 === 0) parts.push(`<text x="${x(m)}" y="${box.y + box.h + 20}" text-anchor="middle">${escape(noteLabel(m))}</text>`);
  }
  for (const f of [-1, -0.5, 0, 0.5, 1]) {
    const c = f * limit;
    parts.push(`<line x1="${box.x}" x2="${box.x + box.w}" y1="${y(c)}" y2="${y(c)}" stroke="${c ? '#d8d3c6' : '#222'}"/>`);
    parts.push(`<text x="${box.x - 8}" y="${y(c) + 4}" text-anchor="end">${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c)}</text>`);
  }
  for (const [m, c] of Object.entries(before)) {
    if (m in after) parts.push(`<line x1="${x(m)}" x2="${x(m)}" y1="${y(c)}" y2="${y(after[m])}" stroke="#e0b9a4"/>`);
    parts.push(`<circle cx="${x(m)}" cy="${y(c)}" r="3.4" fill="#fff" stroke="#b4451b" stroke-width="1.6"/>`);
  }
  for (const [m, c] of Object.entries(after)) parts.push(`<circle cx="${x(m)}" cy="${y(c)}" r="3.6" fill="#14784a"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escape(title)}" font-family="system-ui, sans-serif" font-size="13" fill="#333">
<rect width="${W}" height="${H}" fill="#fff"/>
<text x="${box.x}" y="34" font-size="18" font-weight="600" fill="#111">${escape(title)}</text>
<circle cx="${W - 230}" cy="29" r="4" fill="#fff" stroke="#b4451b" stroke-width="1.6"/><text x="${W - 220}" y="34">${escape(words.before)}</text>
<circle cx="${W - 130}" cy="29" r="4" fill="#14784a"/><text x="${W - 120}" y="34">${escape(words.after)}</text>
${parts.join('\n')}
<text x="${box.x}" y="${H - 12}">${escape(words.cents)}</text>
</svg>`;
}

export async function svgToPng(svg) {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width * 2;
  canvas.height = image.height * 2;
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

// Downloads a file, or opens the share sheet on phones when `share` is allowed.
export async function saveFile(name, blob, share = false) {
  const file = new File([blob], name, { type: blob.type });
  if (share && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // closed by the user
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

// A calendar file with one all-day event and an alert.
export function calendarFile(title, date) {
  const day = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const text = title.replace(/[\\;,]/g, '\\$&').replace(/\n/g, ' ');
  const end = new Date(date);
  end.setDate(end.getDate() + 1);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Piano Tuner//EN', 'BEGIN:VEVENT',
    `UID:${Date.now()}@piano-tuner`, `DTSTAMP:${day(new Date())}T000000Z`,
    `DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(end)}`, `SUMMARY:${text}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text}`, 'TRIGGER:PT9H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
