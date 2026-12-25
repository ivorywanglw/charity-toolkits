/** Dates and money as every view writes them. */
export const money = (amount: number) =>
	new Intl.NumberFormat('en-GB', {
		style: 'currency',
		currency: 'GBP',
		maximumFractionDigits: 0
	}).format(amount);

/** Accepts a date or a timestamp. Days are read in UTC so the server and browser agree. */
export const day = (iso: string) =>
	new Date(iso).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});

/** Writes the dates in a source's period text as `day` does. */
export const plainDates = (text: string) => text.replace(/\d{4}-\d{2}-\d{2}/g, (iso) => day(iso));

export const plural = (count: number, one: string, many = `${one}s`) =>
	`${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`;
