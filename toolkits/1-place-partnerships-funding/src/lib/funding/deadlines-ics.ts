/** Deadlines on the board as an iCalendar file (RFC 5545) for any calendar app. */
import type { BoardItem } from './board.ts';

const escape = (value: string) =>
	value
		.replace(/\\/g, '\\\\')
		.replace(/\r?\n/g, '\\n')
		.replace(/([,;])/g, '\\$1');

/** Lines longer than 75 bytes continue on the next line after a space. */
function fold(line: string): string {
	const encoder = new TextEncoder();
	const parts: string[] = [];
	let part = '';
	let size = 0;
	for (const char of line) {
		const bytes = encoder.encode(char).length;
		if (size + bytes > 75) {
			parts.push(part);
			part = ' ';
			size = 1;
		}
		part += char;
		size += bytes;
	}
	return [...parts, part].join('\r\n');
}

const day = (iso: string) => iso.replaceAll('-', '');
const nextDay = (iso: string) =>
	new Date(Date.parse(iso) + 86_400_000).toISOString().slice(0, 10);

export function deadlinesCalendar(items: BoardItem[], now: Date): string {
	const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
	const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Charity toolkits//Funding board//EN'];
	for (const item of items) {
		if (!item.deadline) continue;
		const confirmed = item.checks.deadline.answer === 'yes';
		lines.push(
			'BEGIN:VEVENT',
			`UID:${encodeURIComponent(item.id)}@charity-toolkits`,
			`DTSTAMP:${stamp}`,
			`DTSTART;VALUE=DATE:${day(item.deadline)}`,
			`DTEND;VALUE=DATE:${day(nextDay(item.deadline))}`,
			`SUMMARY:${escape(`${confirmed ? '' : 'Unconfirmed: '}${item.title} closes`)}`,
			`DESCRIPTION:${escape(
				`${item.funder ? `${item.funder}\n` : ''}${
					confirmed ? '' : 'Nobody has confirmed this date with the funder yet.\n'
				}${item.url}`
			)}`,
			`URL:${item.url}`,
			'BEGIN:VALARM',
			'ACTION:DISPLAY',
			'TRIGGER:-P7D',
			`DESCRIPTION:${escape(`${item.title} closes in a week`)}`,
			'END:VALARM',
			'END:VEVENT'
		);
	}
	lines.push('END:VCALENDAR');
	return `${lines.map(fold).join('\r\n')}\r\n`;
}
