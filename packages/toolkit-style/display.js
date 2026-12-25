/*
 * The Display menu: light or dark, and an easier-to-read version. See README.md.
 *
 * Put this script in the <head> of the page itself, so that the choice applies before the first paint.
 * Then put <toolkit-display></toolkit-display> as the last child of the header. The choice stays in
 * this browser. Until somebody makes one, nothing is stored and the page follows the device.
 *
 * <html> always says what is showing: data-theme is "light" or "dark", and data-read is "standard" or
 * "easy". A script that draws its own colours can listen for "toolkit-display-change" on document.
 */
(() => {
	const KEY = 'toolkit-display';
	const THEMES = { device: 'Same as this device', light: 'Light', dark: 'Dark' };
	const root = document.documentElement;
	const deviceIsDark = matchMedia('(prefers-color-scheme: dark)');
	let choice = { theme: 'device', easy: false };
	let last;

	function read() {
		try {
			const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
			choice = {
				theme: Object.hasOwn(THEMES, saved.theme) ? saved.theme : 'device',
				easy: saved.easy === true
			};
		} catch {
			// Storage is off, or holds something else. The choice then lasts for this page only.
		}
	}

	function apply() {
		const dark = choice.theme === 'device' ? deviceIsDark.matches : choice.theme === 'dark';
		root.dataset.theme = dark ? 'dark' : 'light';
		root.dataset.read = choice.easy ? 'easy' : 'standard';
		for (const menu of document.querySelectorAll('toolkit-display')) menu.show?.();
		const showing = `${root.dataset.theme} ${root.dataset.read}`;
		if (showing !== last) document.dispatchEvent(new Event('toolkit-display-change'));
		last = showing;
	}

	function choose(change) {
		choice = { ...choice, ...change };
		try {
			localStorage.setItem(KEY, JSON.stringify(choice));
		} catch {
			// As above.
		}
		apply();
	}

	read();
	apply();
	deviceIsDark.addEventListener('change', apply);
	addEventListener('storage', ({ key }) => {
		if (key !== KEY && key !== null) return;
		choice = { theme: 'device', easy: false };
		read();
		apply();
	});

	const radios = Object.entries(THEMES)
		.map(
			([theme, name]) =>
				`<label><input type="radio" name="toolkit-display-theme" value="${theme}" /> ${name}</label>`
		)
		.join('');

	/* The icon is "letter-case" from Tabler Icons, under the MIT licence in icons/LICENSE. */
	const MENU = `<details>
		<summary>
			<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 15.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M3 19v-10.5a3.5 3.5 0 0 1 7 0v10.5M3 13h7M21 12v7" /></svg>
			Display
		</summary>
		<div class="display-panel">
			<fieldset><legend>Colours</legend>${radios}</fieldset>
			<fieldset>
				<legend>Reading</legend>
				<label><input type="checkbox" aria-describedby="toolkit-display-hint" /> Easier to read</label>
				<p class="hint" id="toolkit-display-hint">Larger text, stronger contrast, and letters that are harder to mix up.</p>
			</fieldset>
		</div>
	</details>`;

	class ToolkitDisplay extends HTMLElement {
		connectedCallback() {
			if (this.firstElementChild) return;
			this.innerHTML = MENU;
			const menu = this.querySelector('details');
			this.addEventListener('change', ({ target }) => {
				choose(target.type === 'radio' ? { theme: target.value } : { easy: target.checked });
			});
			this.addEventListener('keydown', (event) => {
				if (event.key !== 'Escape' || !menu.open) return;
				menu.open = false;
				this.querySelector('summary').focus();
			});
			document.addEventListener('click', ({ target }) => {
				if (!this.contains(target)) menu.open = false;
			});
			this.show();
		}

		show() {
			for (const radio of this.querySelectorAll('[type=radio]'))
				radio.checked = radio.value === choice.theme;
			this.querySelector('[type=checkbox]').checked = choice.easy;
		}
	}
	customElements.define('toolkit-display', ToolkitDisplay);
})();
