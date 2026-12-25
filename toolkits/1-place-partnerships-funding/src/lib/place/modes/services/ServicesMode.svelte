<script lang="ts">
	/** Reads Open Referral UK v3 directories, or a file someone already has. */
	import { untrack } from 'svelte';
	import { day, plural } from '#lib/format.js';
	import { FEEDS_CHECKED_ON, reportLink, SERVICE_FEEDS } from '#lib/oruk/feeds.js';
	import { freshness } from '#lib/oruk/freshness.js';
	import { readServicePage, type ServicePage } from '#lib/oruk/services.js';
	import { place } from '#lib/place/state.svelte.js';
	import { serviceLayer, SERVICES_OWNER, sourceOfFeed, type ServiceSource } from './layer.js';

	const MAX_FILE = 5_000_000;
	const now = new Date();
	const today = now.toISOString().slice(0, 10);

	const feed = $derived(SERVICE_FEEDS.find((f) => f.id === place.params.feed) ?? null);
	let typed = $derived(place.params.service ?? '');
	let wanted = $state(1);
	let result = $state.raw<ServicePage | null>(null);
	let source = $state.raw<ServiceSource | null>(null);
	/** How many pages the directory has, kept when one page fails. Undefined until a page has been read. */
	let pages = $state<number | null>();
	let busy = $state(false);
	let error = $state('');

	$effect(() => {
		const chosen = feed;
		const search = chosen?.searchParam ? (place.params.service ?? '') : '';
		const page = wanted;
		if (!chosen) {
			busy = false;
			return;
		}
		const controller = new AbortController();
		busy = true;
		error = '';
		result = null;
		const query = new URLSearchParams({ feed: chosen.id, page: String(page), search });
		fetch(`/api/services?${query}`, { signal: controller.signal })
			.then(async (reply) => {
				const body = (await reply.json()) as ServicePage & { error?: string };
				if (!reply.ok) throw new Error(body.error);
				result = body;
				pages = body.totalPages;
				source = sourceOfFeed(chosen, today);
			})
			.catch((cause) => {
				if (controller.signal.aborted) return;
				error =
					pages === undefined
						? (cause as Error).message || `${chosen.name} could not be read.`
						: `Page ${page} could not be read. Other pages may still work, so try the next one.`;
			})
			.finally(() => {
				if (!controller.signal.aborted) busy = false;
			});
		return () => controller.abort();
	});

	$effect(() => {
		const layer = result && source ? serviceLayer(result.services, source) : null;
		untrack(() => {
			if (layer) place.setLayers(SERVICES_OWNER, [layer]);
			else place.clearLayers(SERVICES_OWNER);
		});
	});
	$effect(() => () => untrack(() => place.clearLayers(SERVICES_OWNER)));

	function choose(id: string) {
		wanted = 1;
		pages = undefined;
		result = null;
		place.setParam('feed', id);
	}

	function search(event: SubmitEvent) {
		event.preventDefault();
		wanted = 1;
		pages = undefined;
		place.setParam('service', typed.trim());
	}

	async function openFile(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		error = '';
		place.setParam('feed', null);
		try {
			if (file.size > MAX_FILE) throw new Error('This file is over 5 MB. Open a smaller one.');
			result = readServicePage(JSON.parse(await file.text()));
			source = { name: file.name, url: '', readOn: today };
		} catch (cause) {
			result = null;
			error =
				cause instanceof SyntaxError ? 'This file is not valid JSON.' : (cause as Error).message;
		}
	}

	const leftOut = $derived(
		result
			? [
					result.skipped.noContact && `${result.skipped.noContact} with no phone, email or website`,
					result.skipped.unreadable && `${result.skipped.unreadable} we could not read`
				].filter(Boolean)
			: []
	);
</script>

<div class="services">
	<form onsubmit={search}>
		<label class="field">
			Directory
			<select value={feed?.id ?? ''} onchange={(e) => choose(e.currentTarget.value)}>
				<option value="">Choose a directory</option>
				{#each SERVICE_FEEDS as option (option.id)}
					<option value={option.id}>{option.name}: {option.covers}</option>
				{/each}
			</select>
		</label>
		{#if feed?.searchParam}
			<label class="field">
				Words to look for
				<input bind:value={typed} maxlength="100" placeholder="e.g. lunch club" />
			</label>
			<button type="submit" class="secondary">Find</button>
		{/if}
	</form>
	{#if feed && !feed.searchParam}
		<p class="muted">This directory has no word search, so you can only page through it.</p>
	{/if}
	<p class="muted">
		These {SERVICE_FEEDS.length} directories met the national standard on {day(FEEDS_CHECKED_ON)}.
		If your area is not covered, there is no feed here. It does not mean there are no services.
	</p>
	<label class="file">
		Or open a directory file you have (Open Referral UK v3, JSON). It stays in your browser.
		<input type="file" accept="application/json,.json" onchange={openFile} />
	</label>

	<div aria-live="polite">
		{#if busy}<p class="muted">Reading the directory…</p>{/if}
		{#if error}<p class="error">{error}</p>{/if}
		{#if result && source}
			<p>
				{result.totalItems === null ? 'Services' : plural(result.totalItems, 'service')} in {source.name}{place
					.params.service && feed?.searchParam
					? ` for “${place.params.service}”`
					: ''}. Page {result.page}{result.totalPages === null
					? ''
					: ` of ${Math.max(1, result.totalPages)}`}.
				{#if leftOut.length}Left out of this page: {leftOut.join(', ')}.{/if}
			</p>
		{/if}
	</div>

	{#if result}
		<ul>
			{#each result.services as service (service.id)}
				{@const checked = freshness(service, now)}
				<li>
					<h3>{service.name}</h3>
					{#if service.organisation}<p class="muted">{service.organisation}</p>{/if}
					<p>
						<span
							class="tag"
							class:accent={checked.level === 'recent'}
							class:warn={checked.level === 'old' || checked.level === 'unknown'}
						>
							{checked.label}
						</span>
						{#if service.status !== 'active'}<span class="tag warn">
								{service.status === 'closed' ? 'Closed' : 'Temporarily closed'}
							</span>{/if}
					</p>
					{#if service.alert}<p class="notice">{service.alert}</p>{/if}
					{#if service.description}<p class="description">{service.description}</p>{/if}
					<dl>
						{#each [['Where', [...new Set(service.locations.map((l) => l.label))]
									.slice(0, 3)
									.join('; ') || service.areas.join(', ')], ['Who for', service.who], ['When', service.when], ['Cost', service.cost]] as [term, value]}
							{#if value}<div>
									<dt>{term}</dt>
									<dd>{value}</dd>
								</div>{/if}
						{/each}
					</dl>
					{#if service.missing.length}<p class="muted">
							The directory does not say: {service.missing.join(', ')}.
						</p>{/if}
					{#if service.status === 'closed'}
						<p>The directory marks this service as closed, so we show no way to contact it.</p>
					{:else}
						<p class="contact">
							{#if service.phone}<a
									class="btn secondary"
									href="tel:{service.phone.replace(/[^\d+]/g, '')}"
								>
									Call {service.phone}
								</a>{/if}
							{#if service.email}<a class="btn secondary" href="mailto:{service.email}">
									Email
								</a>{/if}
							{#if service.url}<a
									class="btn secondary"
									href={service.url}
									target="_blank"
									rel="noreferrer"
								>
									Website
								</a>{/if}
						</p>
					{/if}
					<p class="muted">
						{#if feed}
							{@const report = reportLink(feed, service)}
							Listing published by {feed.publisher}.
							{#if report}
								<a href={report}>
									Report a problem<span class="sr-only"> with {service.name}</span>
								</a>
								in an email from you to them.
							{:else}
								It gives no address for reporting a problem. Tell the organisation that runs the
								service.
							{/if}
						{:else}
							Listing from {source?.name}. The file does not say where to report a problem.
						{/if}
					</p>
				</li>
			{/each}
		</ul>
	{/if}
	{#if feed && (pages === null || (pages && pages > 1))}
		<nav aria-label="Pages of services">
			<button type="button" class="secondary" disabled={wanted <= 1} onclick={() => wanted--}>
				Previous
			</button>
			<button
				type="button"
				class="secondary"
				disabled={pages !== null && wanted >= pages}
				onclick={() => wanted++}
			>
				Next
			</button>
		</nav>
	{/if}
</div>

<style>
	.services,
	.services li {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.5rem;
	}
	/* Its own width would widen the page on a phone when the text is large. */
	input[type='file'] {
		width: 100%;
	}
	form {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
		align-items: end;
	}
	form .field {
		flex: 1 1 12rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
	}
	.file {
		display: grid;
		gap: 0.3rem;
		font-size: var(--text-sm);
		color: var(--ink-2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.9rem;
	}
	li {
		padding-top: 0.9rem;
		border-top: 1px solid var(--line);
	}
	h3 {
		margin: 0;
		font-size: 0.98rem;
	}
	.description {
		display: -webkit-box;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	dl {
		margin: 0;
		font-size: var(--text-sm);
	}
	dl div {
		display: grid;
		grid-template-columns: 4.5rem 1fr;
	}
	dt {
		color: var(--muted);
	}
	dd {
		margin: 0;
	}
	.contact {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		align-items: center;
	}
	.contact .btn {
		text-decoration: none;
		font-size: var(--text-sm);
		padding: 0.35rem 0.65rem;
	}
	nav {
		display: flex;
		gap: 0.5rem;
	}
	nav button:disabled {
		cursor: default;
	}
</style>
