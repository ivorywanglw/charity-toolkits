export type AppSettings = {
	defaultRadius: number;
	defaultCountry: 'ew' | 'sc' | 'ni';
	defaultSort: 'match' | 'distance' | 'income';
	defaultIncomePreset: string;
	defaultRegisteredAfter: '' | '1' | '3' | '5' | '10' | '20';
	excludeSchoolPta: boolean;
	requireWebsite: boolean;
	requireAccounts: boolean;
	draftSummaries: boolean;
	mapBasemap: 'modern' | 'osm';
	defaultMapRegion: 'uk' | 'london' | 'manchester' | 'bristol' | 'birmingham';
	peerResultLimit: number;
	orgName: string;
	orgNumber: string;
	orgPostcode: string;
};

export const DEFAULT_SETTINGS: AppSettings = {
	defaultRadius: 5,
	defaultCountry: 'ew',
	defaultSort: 'match',
	defaultIncomePreset: 'any',
	defaultRegisteredAfter: '',
	excludeSchoolPta: true,
	requireWebsite: false,
	requireAccounts: false,
	draftSummaries: true,
	mapBasemap: 'modern',
	defaultMapRegion: 'uk',
	peerResultLimit: 20,
	orgName: '',
	orgNumber: '',
	orgPostcode: ''
};

export const SETTINGS_KEY = 'cpf_settings_v1';
const CHOICES: Partial<Record<keyof AppSettings, readonly unknown[]>> = {
	defaultRadius: [1, 3, 5, 10, 15, 25],
	defaultCountry: ['ew', 'sc', 'ni'],
	defaultSort: ['match', 'distance', 'income'],
	defaultRegisteredAfter: ['', '1', '3', '5', '10', '20'],
	mapBasemap: ['modern', 'osm'],
	defaultMapRegion: ['uk', 'london', 'manchester', 'bristol', 'birmingham']
};

/** Keeps known settings with sensible values. Anything else, old contact details included, is dropped. */
export function readSettings(raw: unknown): AppSettings {
	const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const settings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
	for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS)) {
		const value = saved[key];
		if (typeof value !== typeof fallback) continue;
		const choices = CHOICES[key as keyof AppSettings];
		if (choices && !choices.includes(value)) continue;
		settings[key] = typeof value === 'string' ? value.slice(0, 200) : value;
	}
	const limit = Math.round(settings.peerResultLimit as number);
	settings.peerResultLimit = Number.isFinite(limit)
		? Math.min(28, Math.max(10, limit))
		: DEFAULT_SETTINGS.peerResultLimit;
	return settings as AppSettings;
}

/** Reads only. A write here would undo settings that another tab is storing at the same time. */
export function loadSettings(): AppSettings {
	if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
	try {
		const raw = localStorage.getItem(SETTINGS_KEY);
		return raw ? readSettings(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
	} catch {
		return { ...DEFAULT_SETTINGS };
	}
}

export function saveSettings(settings: AppSettings) {
	try {
		localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
	} catch {
		/* Storage can be blocked or full; the settings still apply to this page. */
	}
}
