<script lang="ts">
	import { resolve } from '$app/paths';
	import { questions } from '#lib/questions.ts';

	const ours = questions.filter((q) => q.origin === 'this-toolkit').length;
	const controls = new Set(questions.flatMap((q) => q.control ?? []));
</script>

<svelte:head><title>Sources and limits · IT check-up</title></svelte:head>

<h1>Sources and limits</h1>

<h2>What this can’t tell you</h2>
<ul>
	<li>It records what your supplier says. It does not test your systems.</li>
	<li>
		Good answers to these questions don’t mean you would pass Cyber Essentials, and backups are not
		part of that scheme at all. Ask about them anyway.
	</li>
	<li>The message check follows fixed rules. It can miss a clever scam.</li>
	<li>It is general information and not legal or security advice.</li>
</ul>

<h2>Where the questions come from</h2>
<p>
	{questions.length - ours} of the {questions.length} supplier questions, with their good answers and
	red flags, come from
	<a href="https://github.com/geocontrol/supplier-checkup" rel="noreferrer">Supplier Check-Up</a>
	by Mark Simpkins, built at Charity Tools Hack Day #1 and used under the MIT licence. We wrote the other
	{ours} so that the list touches all {controls.size} Cyber Essentials controls. We also chose which six
	to ask first.
</p>
<p>
	The control names and the 14-day rule for updates are from the
	<a
		href="https://www.ncsc.gov.uk/files/cyber-essentials-requirements-for-it-infrastructure-v3-3.pdf"
		rel="noreferrer"
	>
		Cyber Essentials requirements, version 3.3
	</a>. Its
	<a
		href="https://www.ncsc.gov.uk/blogs/outsourced-it-make-cyber-essentials-easier"
		rel="noreferrer"
	>
		scheme for checking managed IT services
	</a>
	opened in December 2026. It covers one named service at a time, and using one does not certify your
	charity. The NCSC has its own, longer
	<a href="https://www.ncsc.gov.uk/guidance/supplier-assurance-questions" rel="noreferrer">
		supplier assurance questions
	</a>.
</p>

<h2>Where the software facts come from</h2>
<p>
	Charity prices come from each seller’s own page, and support dates from each maker’s. We give the
	day we read each price. Only the seller can decide whether you qualify.
</p>

<h2>Where the message check comes from</h2>
<p>
	It is based on the NCSC’s
	<a href="https://www.ncsc.gov.uk/collection/phishing-scams/spot-scams" rel="noreferrer">
		signs of a scam
	</a>
	and
	<a
		href="https://www.takefive-stopfraud.org.uk/protect-yourself/invoice-and-mandate/"
		rel="noreferrer"
	>
		Take Five’s advice on invoice fraud
	</a>. The six questions and the rules are ours. Neither organisation has reviewed them.
</p>

<h2>What to do next about cyber security</h2>
<p>
	The NCSC’s free
	<a href="https://www.ncsc.gov.uk/cyberactiontoolkit" rel="noreferrer">Cyber Action Toolkit</a>
	gives small organisations one step at a time. If you want the Cyber Essentials certificate, the government’s
	<a
		href="https://www.gov.uk/government/publications/cyber-essentials-funding-package/cyber-essentials-funding-package"
		rel="noreferrer"
	>
		First Step Fund
	</a>
	takes 75% off a new one until the end of March 2027, or until the money runs out. Its page does not
	say whether charities qualify, so ask.
</p>

<h2>Licences</h2>
<p>
	The code is open source. The site also uses other people’s work, under the terms in our
	<a href={resolve('/licences.txt')} data-sveltekit-reload>licence notices</a>.
</p>
