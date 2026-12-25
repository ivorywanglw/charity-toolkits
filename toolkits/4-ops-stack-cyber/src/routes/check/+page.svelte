<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { newId } from 'record-helpers';
	import { plural } from '#lib/format.ts';
	import { firstQuestions } from '#lib/questions.ts';
	import { LIMITS } from '#lib/state.ts';
	import { store } from '#lib/store.svelte.ts';
	import { summariseSupplier } from '#lib/summary.ts';

	let name = $state('');
	let services = $state('');
	let error = $state('');
	let nameInput = $state<HTMLInputElement>();

	const suppliers = $derived(store.data.suppliers.map(summariseSupplier));

	function add(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim()) {
			error = 'Enter the supplier’s name.';
			nameInput?.focus();
			return;
		}
		if (store.data.suppliers.length >= LIMITS.suppliers) {
			error = `You can add up to ${LIMITS.suppliers} suppliers.`;
			return;
		}
		const id = newId();
		store.data.suppliers.push({ id, name: name.trim(), services: services.trim(), answers: {} });
		goto(`${resolve('/check/supplier')}?id=${id}`);
	}
</script>

<svelte:head><title>IT suppliers · IT check-up</title></svelte:head>

<h1>Your IT suppliers</h1>
<p class="lead">
	Anyone outside the charity who looks after your computers, email, website or records.
</p>

{#if store.ready}
	{#each suppliers as { supplier, concerns, unsure, good, toAsk } (supplier.id)}
		<article class="card">
			<h2><a href="{resolve('/check/supplier')}?id={supplier.id}">{supplier.name}</a></h2>
			{#if supplier.services}<p class="muted">{supplier.services}</p>{/if}
			<div class="row">
				{#if concerns.length}<span class="tag bad">
						{plural(concerns.length, 'concern')}
					</span>{/if}
				{#if unsure.length}<span class="tag warn">{unsure.length} not sure</span>{/if}
				{#if good.length}<span class="tag good">{plural(good.length, 'good answer')}</span>{/if}
				<span class="muted">
					{toAsk.length
						? `${toAsk.length} of ${firstQuestions.length} first questions still to answer`
						: 'All first questions answered'}
				</span>
			</div>
		</article>
	{/each}

	<form class="card" onsubmit={add} novalidate>
		<h2>{suppliers.length ? 'Add another supplier' : 'Add your main IT supplier'}</h2>
		<p>
			<label for="supplier-name">Supplier’s name</label>
			<span class="hint" id="name-hint">The company, not a person.</span>
			<input
				id="supplier-name"
				bind:this={nameInput}
				bind:value={name}
				maxlength={LIMITS.name}
				aria-invalid={!!error}
				aria-describedby="name-hint {error ? 'name-error' : ''}"
			/>
			{#if error}<span class="error" id="name-error" role="alert">{error}</span>{/if}
		</p>
		<p>
			<label for="supplier-services">What they do for you (optional)</label>
			<span class="hint" id="services-hint">For example, email and laptops.</span>
			<input
				id="supplier-services"
				bind:value={services}
				maxlength={LIMITS.name}
				aria-describedby="services-hint"
			/>
		</p>
		<button class="button primary">Add supplier</button>
	</form>
{/if}

<style>
	.card h2 {
		margin: 0 0 6px;
	}
</style>
