<script lang="ts">
	import { day } from '#lib/format.js';
	import { FEEDS_CHECKED_ON, SERVICE_FEEDS } from '#lib/oruk/feeds.js';
	import { aboutSections } from '#lib/place/registry.js';
	import outfit from 'toolkit-style/fonts/Outfit-OFL.txt?raw';
	import atkinson from 'toolkit-style/fonts/AtkinsonHyperlegibleNext-OFL.txt?raw';
	import baskerville from 'toolkit-style/fonts/LibreBaskerville-OFL.txt?raw';
	import icons from 'toolkit-style/icons/LICENSE?raw';
	import KeepCopy from '#lib/workspace/KeepCopy.svelte';
	import PlaceAboutSections from '#lib/place/shell/PlaceAboutSections.svelte';
</script>

<svelte:head><title>Sources and limits | Place, Partnerships &amp; Funding</title></svelte:head>

<h1>Where the information comes from</h1>
<p class="lead">
	Everything here is public information. The app keeps no accounts and stores no personal data. Your
	settings and verification board stay in this browser. <KeepCopy />
</p>

<div class="grid">
	<article class="card">
		<h2>Funding programmes</h2>
		<p>
			We read each funder's own page and record its conditions with a link and the date we read it.
			We stop using those conditions once the review is out of date.
		</p>
		<p>A match is a reason to read the funder's page. It does not mean you are eligible.</p>
	</article>
	<article class="card">
		<h2>Past grants</h2>
		<p>
			Awards that funders publish in the 360Giving standard. They show who a funder has supported.
			They do not show what is open now. The copy in the app covers charities across the UK for the
			last five years. It leaves out funders that do not publish, and awards published without a
			place.
		</p>
		<a href="https://www.360giving.org/" target="_blank" rel="noreferrer">360Giving</a>
	</article>
	<article class="card">
		<h2>Charity register</h2>
		<p>
			The app keeps its own copy of the three official registers: name, status, latest income,
			purpose, website and postcode. Each result gives the date of the copy. If a fact is wrong, ask
			the charity to correct its register entry.
		</p>
		<p>
			Trustees in common are counts made from the Charity Commission’s data for London charities.
			The app holds no trustee’s name.
		</p>
		<p>
			Contains public sector information licensed under the Open Government Licence v3.0. Contains
			information from the Scottish Charity Register supplied by the Office of the Scottish Charity
			Regulator and licensed under the Open Government Licence v.3.0. This app is not the Scottish
			Charity Register.
		</p>
		<ul>
			<li>
				<a
					href="https://register-of-charities.charitycommission.gov.uk/en/register/full-register-download"
					target="_blank"
					rel="noreferrer"
				>
					England and Wales
				</a>
			</li>
			<li>
				<a
					href="https://www.oscr.org.uk/about-charities/search-the-register/download-the-scottish-charity-register/"
					target="_blank"
					rel="noreferrer"
				>
					Scotland
				</a>
			</li>
			<li>
				<a
					href="https://www.charitycommissionni.org.uk/charity-search/"
					target="_blank"
					rel="noreferrer"
				>
					Northern Ireland
				</a>
			</li>
		</ul>
	</article>
	<article class="card">
		<h2>Service directories</h2>
		<p>
			Directories that publish in the Open Referral UK format. On {day(FEEDS_CHECKED_ON)} we listed
			{SERVICE_FEEDS.length} that met the standard:
		</p>
		<ul>
			{#each SERVICE_FEEDS as feed (feed.id)}<li>{feed.name} ({feed.covers})</li>{/each}
		</ul>
		<a href="https://openreferraluk.org/" target="_blank" rel="noreferrer">Open Referral UK</a>
	</article>
	<article class="card">
		<h2>Postcodes and maps</h2>
		<p>
			Postcodes.io turns a postcode into a point on the map. The map background comes from Esri or
			OpenStreetMap.
		</p>
		<a href="https://postcodes.io/" target="_blank" rel="noreferrer">Postcodes.io</a>
	</article>
	<article class="card">
		<h2>Optional web search and drafts</h2>
		<p>
			If the person running the app adds a key, Tavily searches the web for more programmes and a
			language model can draft a partnership summary from the public facts on screen. Every web
			result says that it still needs verification.
		</p>
	</article>
	<article class="card">
		<h2>Fonts and icons</h2>
		<p>The licences of the fonts and icons that this app sends to your browser.</p>
		{#each [['Outfit font', outfit], ['Libre Baskerville font', baskerville], ['Atkinson Hyperlegible Next font', atkinson], ['Tabler icons', icons]] as [name, text] (name)}
			<details>
				<summary>{name}</summary>
				<pre>{text}</pre>
			</details>
		{/each}
	</article>
</div>

<PlaceAboutSections sections={aboutSections} />

<style>
	h2 {
		font-size: 1.15rem;
	}
	.lead {
		max-width: 68ch;
		margin: 0.4rem 0 1.2rem;
		color: var(--ink-2);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(17rem, 100%), 1fr));
		gap: 0.9rem;
		margin-bottom: 1.25rem;
	}
	article {
		font-size: var(--text-sm);
	}
	p {
		margin: 0.4rem 0;
	}
	pre {
		max-height: 16rem;
		overflow: auto;
		white-space: pre-wrap;
		font-size: var(--text-sm);
	}
	ul {
		margin: 0.3rem 0;
		padding-left: 1.1rem;
	}
</style>
