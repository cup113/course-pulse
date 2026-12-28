<script lang="ts">
	import type { CoursePrediction } from '#lib/types.ts';
	import { buildSparkline } from '#lib/sparkline.ts';
	import { formatCompact } from '#lib/format.ts';

	let { prediction, sparkId }: { prediction: CoursePrediction; sparkId: string } = $props();

	const shape = $derived.by(() => {
		const stats = prediction.stats;
		if (!stats) return null;
		return buildSparkline(
			prediction.histogram,
			prediction.histogramMin,
			prediction.histogramMax,
			stats.p15,
			stats.p50,
			stats.p85
		);
	});

	const gradientId = $derived(`dist-${sparkId}`);

	const percentages = $derived.by(() => {
		const weights = prediction.weights;
		if (weights.total <= 0) return { published: 0, pending: 0, upcoming: 0 };
		return {
			published: Math.round((weights.published / weights.total) * 100),
			pending: Math.round((weights.pending / weights.total) * 100),
			upcoming: Math.round((weights.upcoming / weights.total) * 100)
		};
	});

	const weightMismatch = $derived(
		prediction.weights.total > 0 && Math.abs(prediction.weights.total - 100) > 0.005
	);
</script>

{#if prediction.stats && shape}
	<div class="fc-top">
		<span class="fc-range">
			{prediction.stats.p15.toFixed(1)}<span>–</span>{prediction.stats.p85.toFixed(1)}
		</span>
		<span class="fc-badge" title="70% 预测区间（P15–P85）">70%</span>
	</div>

	<svg class="fc-spark" viewBox="0 0 170 30" preserveAspectRatio="none" aria-hidden="true">
		<defs>
			<linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
				<stop offset="0" stop-color="#ebe6dc" />
				<stop offset={shape.bandStart} stop-color="#ebe6dc" />
				<stop offset={shape.bandStart} stop-color="#bfd593" />
				<stop offset={shape.bandEnd} stop-color="#bfd593" />
				<stop offset={shape.bandEnd} stop-color="#ebe6dc" />
				<stop offset="1" stop-color="#ebe6dc" />
			</linearGradient>
		</defs>
		<path d={shape.area} fill={`url(#${gradientId})`} />
		<path d={shape.line} fill="none" stroke="#91a276" stroke-width="1.2" />
		<path d={`M${shape.medianX} 10V28`} stroke="#617550" stroke-width="1" stroke-dasharray="2 2" />
	</svg>

	<div class="fc-stats">
		<span>P1 <b>{prediction.stats.p1.toFixed(1)}</b></span>
		<span>中位 <b>{prediction.stats.p50.toFixed(1)}</b></span>
		<span>P99 <b>{prediction.stats.p99.toFixed(1)}</b></span>
	</div>

	<div
		class="wbar"
		role="img"
		title={`已公布 ${percentages.published}% · 未公布 ${percentages.pending}% · 未完成 ${percentages.upcoming}%`}
		aria-label={`权重拆分：已公布 ${percentages.published}%，未公布 ${percentages.pending}%，未完成 ${percentages.upcoming}%`}
	>
		<span class="w-pub" style:width={`${percentages.published}%`}></span>
		<span class="w-pend" style:width={`${percentages.pending}%`}></span>
		<span class="w-up" style:width={`${percentages.upcoming}%`}></span>
	</div>
	<div class="wlegend">
		<span>其中 <b>{percentages.published}%</b> 已公布</span>
	</div>
	{#if weightMismatch}
		<div class="weight-warning" title="预测按已设权重的相对比例计算">
			权重合计 {formatCompact(prediction.weights.total)}%
		</div>
	{/if}
{:else}
	<div class="fc-empty">
		<strong>暂无预测</strong>
		<span>添加带权重的考核分项后生成</span>
	</div>
{/if}
