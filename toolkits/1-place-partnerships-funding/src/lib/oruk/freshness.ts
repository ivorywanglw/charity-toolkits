/** How recently a service record was checked, for the badge beside it. */

export type Freshness = {
	level: 'recent' | 'ageing' | 'old' | 'unknown';
	label: string;
};

const DAY = 86_400_000;
const RECENT_DAYS = 183;
const AGEING_DAYS = 365;

const longDate = (day: string) =>
	new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});

/**
 * Only an assured date says that somebody checked the details. A change date alone can be a bulk
 * import, so it never earns the "recent" level.
 */
export function freshness(
	record: { assuredOn: string | null; modifiedOn: string | null },
	now: Date
): Freshness {
	const age = (day: string) => (now.getTime() - Date.parse(`${day}T00:00:00Z`)) / DAY;
	const { assuredOn, modifiedOn } = record;
	if (assuredOn && age(assuredOn) >= -1) {
		const days = age(assuredOn);
		return {
			level: days <= RECENT_DAYS ? 'recent' : days <= AGEING_DAYS ? 'ageing' : 'old',
			label: `Checked ${longDate(assuredOn)}`
		};
	}
	if (modifiedOn && age(modifiedOn) >= -1)
		return {
			level: age(modifiedOn) <= AGEING_DAYS ? 'ageing' : 'old',
			label: `Changed ${longDate(modifiedOn)}, no check recorded`
		};
	return { level: 'unknown', label: 'No check date published' };
}
