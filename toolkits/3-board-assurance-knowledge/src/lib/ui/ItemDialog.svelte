<script lang="ts">
	import { contactIn } from '#lib/charity/clean.js';
	import { personalDataIn } from '#lib/charity/personal-data.js';
	import { charity } from '#lib/charity/store.svelte.js';
	import {
		EFFORT_LABELS,
		KIND_LABELS,
		LIMITS,
		type Effort,
		type Item,
		type ItemKind
	} from '#lib/charity/types.js';
	import { newId } from '#lib/new-id.js';
	import { TOPICS, topicById } from '#lib/rules/topics.js';

	const uid = $props.id();
	let dialog: HTMLDialogElement;
	let form = $state<Item>(blank(null));
	let isNew = $state(true);
	let submitted = $state(false);
	let confirmingRemoval = $state(false);
	let needsReview = $state(true);
	/** False once the person types an interval, so that a new topic does not overwrite it. */
	let intervalIsOurs = $state(true);

	const topic = $derived(form.topicId ? topicById.get(form.topicId) : undefined);
	const rolesInUse = $derived([
		...new Set(charity.data.items.map((item) => item.ownerRole).filter(Boolean))
	]);
	const errors = $derived.by(() => {
		const found: Partial<
			Record<'title' | 'says' | 'ownerRole' | 'location' | 'lastReviewedOn' | 'months', string>
		> = {};
		if (!form.title.trim()) found.title = 'Give the document a title.';
		const inTitle = personalDataIn(form.title);
		if (inTitle) found.title = `Take out what looks like ${inTitle}.`;
		const inSays = personalDataIn(form.says);
		if (inSays) found.says = `Take out what looks like ${inSays}. Name a role instead.`;
		const personal = personalDataIn(form.ownerRole);
		if (personal) found.ownerRole = `This looks like ${personal}. Use a role, such as Treasurer.`;
		const inLocation = contactIn(form.location);
		if (inLocation)
			found.location = `Take out what looks like ${inLocation}. Name a folder instead.`;
		if (form.lastReviewedOn && form.lastReviewedOn > charity.today)
			found.lastReviewedOn = 'The last review cannot be in the future.';
		const months = form.reviewEveryMonths;
		if (
			needsReview &&
			!(Number.isInteger(months) && months! >= 1 && months! <= LIMITS.reviewEveryMonths)
		)
			found.months = `Enter a whole number of months from 1 to ${LIMITS.reviewEveryMonths}.`;
		return found;
	});

	function blank(topicId: string | null): Item {
		return {
			id: newId(),
			kind: topicId === 'governing-document' ? 'governing-document' : 'policy',
			title: '',
			topicId,
			says: '',
			ownerRole: '',
			location: '',
			lastReviewedOn: null,
			reviewEveryMonths: (topicId && topicById.get(topicId)?.reviewEveryMonths) || 24,
			effort: 1,
			plannedMonth: null,
			onInductionPage: true,
			history: []
		};
	}

	export function add(topicId: string | null = null) {
		show(blank(topicId), true);
	}

	export function edit(item: Item) {
		show($state.snapshot(item), false);
	}

	function show(item: Item, fresh: boolean) {
		form = item;
		isNew = fresh;
		intervalIsOurs = fresh;
		needsReview = item.reviewEveryMonths !== null;
		submitted = false;
		confirmingRemoval = false;
		dialog.showModal();
	}

	function onTopicChange() {
		if (intervalIsOurs && topic) form.reviewEveryMonths = topic.reviewEveryMonths;
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		submitted = true;
		if (Object.keys(errors).length > 0) {
			// Wait for the messages to appear, then go to the first field that needs a change.
			requestAnimationFrame(() =>
				dialog.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
			);
			return;
		}
		// Another tab may have recorded a review while this form was open.
		const stored = charity.data.items.find((item) => item.id === form.id);
		const reviewed =
			stored && stored.history.length > form.history.length ? $state.snapshot(stored) : null;
		charity.putItem({
			...$state.snapshot(form),
			history: reviewed?.history ?? $state.snapshot(form.history),
			title: form.title.trim(),
			says: form.says.trim(),
			ownerRole: form.ownerRole.trim(),
			location: form.location.trim(),
			lastReviewedOn: reviewed ? reviewed.lastReviewedOn : form.lastReviewedOn || null,
			reviewEveryMonths: needsReview ? form.reviewEveryMonths : null,
			plannedMonth: needsReview ? (reviewed ?? form).plannedMonth : null,
			onInductionPage: form.kind !== 'resource' && form.onInductionPage
		});
		dialog.close();
	}

	function remove() {
		if (!confirmingRemoval) {
			confirmingRemoval = true;
			return;
		}
		charity.removeItem(form.id);
		dialog.close();
	}

	const shown = (field: keyof typeof errors) => (submitted ? errors[field] : undefined);
</script>

{#snippet problem(field: keyof typeof errors)}
	{#if shown(field)}<p class="error" id="{uid}-{field}-error">{shown(field)}</p>{/if}
{/snippet}

<dialog bind:this={dialog} aria-labelledby="{uid}-heading">
	<form class="stack" onsubmit={save} novalidate>
		<h2 id="{uid}-heading">{isNew ? 'Add a document or decision' : 'Change this entry'}</h2>

		<div class="pair">
			<div class="field">
				<label for="{uid}-kind">Type</label>
				<select id="{uid}-kind" bind:value={form.kind}>
					{#each Object.entries(KIND_LABELS) as [kind, label] (kind)}
						<option value={kind as ItemKind}>{label}</option>
					{/each}
				</select>
			</div>
			<div class="field">
				<label for="{uid}-topic">Topic</label>
				<select id="{uid}-topic" bind:value={form.topicId} onchange={onTopicChange}>
					<option value={null}>No topic</option>
					{#each TOPICS as option (option.id)}
						<option value={option.id}>{option.title}</option>
					{/each}
				</select>
			</div>
		</div>

		<div class="field">
			<label for="{uid}-title">Title</label>
			<input
				id="{uid}-title"
				bind:value={form.title}
				maxlength={LIMITS.title}
				list="{uid}-titles"
				autocomplete="off"
				aria-invalid={Boolean(shown('title'))}
				aria-describedby={shown('title') ? `${uid}-title-error` : undefined}
			/>
			<datalist id="{uid}-titles">
				{#each topic?.usualDocuments ?? [] as title (title)}<option value={title}></option>{/each}
			</datalist>
			{@render problem('title')}
		</div>

		<div class="field">
			<label for="{uid}-says">What it says, in a sentence or two</label>
			<p class="hint" id="{uid}-says-hint">
				What a new trustee needs to know. Do not include names or casework.
			</p>
			<textarea
				id="{uid}-says"
				rows="2"
				bind:value={form.says}
				maxlength={LIMITS.says}
				aria-invalid={Boolean(shown('says'))}
				aria-describedby="{uid}-says-hint {shown('says') ? `${uid}-says-error` : ''}"></textarea>
			{@render problem('says')}
		</div>

		<div class="pair">
			<div class="field">
				<label for="{uid}-owner">Who keeps it up to date</label>
				<input
					id="{uid}-owner"
					bind:value={form.ownerRole}
					maxlength={LIMITS.ownerRole}
					list="{uid}-roles"
					autocomplete="off"
					aria-invalid={Boolean(shown('ownerRole'))}
					aria-describedby="{uid}-owner-hint {shown('ownerRole') ? `${uid}-ownerRole-error` : ''}"
				/>
				<p class="hint" id="{uid}-owner-hint">A role, not a person’s name.</p>
				<datalist id="{uid}-roles">
					{#each rolesInUse as role (role)}<option value={role}></option>{/each}
				</datalist>
				{@render problem('ownerRole')}
			</div>
			<div class="field">
				<label for="{uid}-location">Where it is kept</label>
				<input
					id="{uid}-location"
					bind:value={form.location}
					maxlength={LIMITS.location}
					autocomplete="off"
					aria-invalid={Boolean(shown('location'))}
					aria-describedby="{uid}-location-hint {shown('location') ? `${uid}-location-error` : ''}"
				/>
				<p class="hint" id="{uid}-location-hint">A web address, or a folder name.</p>
				{@render problem('location')}
			</div>
		</div>

		<div class="pair">
			<div class="field">
				<label for="{uid}-reviewed">
					{form.kind === 'decision' ? 'Decided or last confirmed' : 'Last reviewed'}
				</label>
				<input
					id="{uid}-reviewed"
					type="date"
					max={charity.today}
					bind:value={form.lastReviewedOn}
					aria-invalid={Boolean(shown('lastReviewedOn'))}
					aria-describedby="{uid}-reviewed-hint {shown('lastReviewedOn')
						? `${uid}-lastReviewedOn-error`
						: ''}"
				/>
				<p class="hint" id="{uid}-reviewed-hint">Leave blank if nobody knows.</p>
				{@render problem('lastReviewedOn')}
			</div>
			<div class="field">
				<label for="{uid}-months">Review every (months)</label>
				<input
					id="{uid}-months"
					type="number"
					min="1"
					max={LIMITS.reviewEveryMonths}
					disabled={!needsReview}
					bind:value={form.reviewEveryMonths}
					oninput={() => (intervalIsOurs = false)}
					aria-invalid={Boolean(shown('months'))}
					aria-describedby="{uid}-months-hint {shown('months') ? `${uid}-months-error` : ''}"
				/>
				<p class="hint" id="{uid}-months-hint">
					{#if topic?.reviewBasis}
						This interval comes from the Commission’s guidance. Your board can choose another.
					{:else}
						The number we fill in is a suggestion, not a rule.
					{/if}
				</p>
				{@render problem('months')}
			</div>
		</div>

		<label class="check">
			<input type="checkbox" checked={!needsReview} onchange={() => (needsReview = !needsReview)} />
			It needs no regular review
		</label>

		{#if needsReview}
			<div class="field">
				<label for="{uid}-effort">How much work is a review?</label>
				<select id="{uid}-effort" bind:value={form.effort}>
					{#each Object.entries(EFFORT_LABELS) as [effort, label] (effort)}
						<option value={Number(effort) as Effort}>{label}</option>
					{/each}
				</select>
			</div>
		{/if}

		{#if form.kind !== 'resource'}
			<label class="check">
				<input type="checkbox" bind:checked={form.onInductionPage} />
				Show it on the induction page
			</label>
		{/if}

		<div class="actions">
			<button class="button primary" type="submit">{isNew ? 'Add it' : 'Save'}</button>
			<button class="button" type="button" onclick={() => dialog.close()}>Cancel</button>
			{#if !isNew}
				<button class="button danger end" type="button" onclick={remove}>
					{confirmingRemoval ? 'Yes, remove it and its history' : 'Remove from the list'}
				</button>
			{/if}
		</div>
	</form>
</dialog>

<style>
	dialog {
		width: min(44rem, calc(100vw - 1.5rem));
	}

	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 1rem;
	}

	.end {
		margin-left: auto;
	}
</style>
