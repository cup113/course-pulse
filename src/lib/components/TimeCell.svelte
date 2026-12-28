<script lang="ts">
	import { describeEvent } from '#lib/format.ts';
	import type { AssessmentItem } from '#lib/types.ts';

	let { item }: { item: AssessmentItem } = $props();

	const event = $derived(describeEvent(item));
</script>

{#if event.date}
	<span class="ddl-date">{event.date}</span>
{/if}
{#if event.sub}
	<span
		class={event.date ? `ddl-sub ${event.subClass}`.trim() : `muted-note ${event.subClass}`.trim()}
	>
		{event.sub}
	</span>
{/if}
