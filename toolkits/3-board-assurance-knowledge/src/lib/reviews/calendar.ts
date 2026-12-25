import type { Item } from '../charity/types.js';
import { lastDayOf, today } from './dates.js';
import { reviewBy } from './status.js';

/** RFC 5545 text: escape the special characters. */
function escapeText(text: string): string {
	return text.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\r?\n/g, '\\n');
}

/** RFC 5545 allows 75 bytes in a line. Longer ones continue after a line break and a space. */
function fold(line: string): string {
	const encoder = new TextEncoder();
	let out = '';
	let bytes = 0;
	for (const char of line) {
		const size = encoder.encode(char).length;
		if (bytes + size > 75) {
			out += '\r\n ';
			bytes = 1;
		}
		out += char;
		bytes += size;
	}
	return out;
}

/** The end of the planned month if there is one, else the due date. A day that has passed becomes today. */
function calendarDay(item: Item, now: string): string | null {
	const day = item.plannedMonth ? lastDayOf(item.plannedMonth) : reviewBy(item);
	return day !== null && day < now ? now : day;
}

/** One all-day event for each review, with a reminder two weeks before. */
export function toCalendar(items: Item[], now: Date): string {
	const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
	const events = items.flatMap((item) => {
		const day = calendarDay(item, today(now));
		if (day === null) return [];
		const summary = `Review: ${item.title}`;
		return [
			'BEGIN:VEVENT',
			`UID:${item.id}@board-toolkit`,
			`DTSTAMP:${stamp}`,
			`DTSTART;VALUE=DATE:${day.replaceAll('-', '')}`,
			`SUMMARY:${escapeText(summary)}`,
			...(item.ownerRole ? [`DESCRIPTION:${escapeText(`Owner: ${item.ownerRole}`)}`] : []),
			'TRANSP:TRANSPARENT',
			'BEGIN:VALARM',
			'ACTION:DISPLAY',
			`DESCRIPTION:${escapeText(summary)}`,
			'TRIGGER:-P14D',
			'END:VALARM',
			'END:VEVENT'
		];
	});
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//board-toolkit//EN',
		...events,
		'END:VCALENDAR'
	]
		.map(fold)
		.join('\r\n')
		.concat('\r\n');
}
