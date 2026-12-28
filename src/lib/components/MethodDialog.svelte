<script lang="ts">
	import Dialog from './Dialog.svelte';

	let { onclose }: { onclose: () => void } = $props();
</script>

<Dialog titleId="method-dialog-title" size="md" {onclose}>
	<header class="dialog-header">
		<div>
			<h2 id="method-dialog-title" class="dialog-title">估分方法</h2>
			<p class="dialog-sub">每门课独立估算，只给出区间，不给出一个假装精确的分数。</p>
		</div>
		<button type="button" class="dialog-close" aria-label="关闭估分方法" onclick={onclose}>
			<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
				<path
					d="m3.5 3.5 9 9m0-9-9 9"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</svg>
		</button>
	</header>

	<div class="dialog-body method-dialog-body">
		<p class="method-intro">
			未公布或未完成的分项没有实际分数。CoursePulse
			让每个待定分项保留三个数，而不是强迫你猜一个确定值。
		</p>

		<ol class="method-steps">
			<li class="method-step">
				<span class="method-num" aria-hidden="true">01</span>
				<div>
					<h3>三点估计</h3>
					<p>
						每个未定分项填写 <b>保底 P15</b>、<b>预期 P50</b>、<b>冲高 P85</b>，范围是 0–100
						分。新建分项默认参考已公布分项的加权平均，也可以手动修改。
					</p>
				</div>
			</li>
			<li class="method-step">
				<span class="method-num" aria-hidden="true">02</span>
				<div>
					<h3>分段采样</h3>
					<p>
						相邻两个分位点之间拟合一段正态分布：<code>σ = (v₂ − v₁) / (z₂ − z₁)</code>，其中
						<code>z</code> 是标准正态分位点。两端沿用最近一段的斜率外推，并截断在 0–100 分。每次模拟，已公布分项直接使用实际分数，其余分项按各自的三点估计抽样。
					</p>
				</div>
			</li>
			<li class="method-step">
				<span class="method-num" aria-hidden="true">03</span>
				<div>
					<h3>加权汇总</h3>
					<p>
						每门课独立模拟 <b>20,000 次</b>，按分项权重加权。权重合计不是 100%
						时，按已设权重的相对比例折算；合计为 0
						时不会生成预测。随机种子由课程固定生成，所以同一份数据每次看到的区间相同。
					</p>
				</div>
			</li>
		</ol>

		<div class="method-results" aria-label="预测结果的三个参数">
			<div class="method-result">
				<span>主区间</span>
				<strong>70%</strong>
				<small>P15–P85，最可能落在的范围</small>
			</div>
			<div class="method-result">
				<span>中位</span>
				<strong>P50</strong>
				<small>模拟结果的中位数</small>
			</div>
			<div class="method-result">
				<span>尾部参考</span>
				<strong>P1 / P99</strong>
				<small>较宽的可能边界</small>
			</div>
		</div>

		<p class="method-reference">
			估算思路参考
			<a href="https://github.com/cup113/G-Score" target="_blank" rel="noopener noreferrer">
				cup113/G-Score
			</a>
			的百分位分段正态与 Monte Carlo 方法，并按课程分项场景重新设计为三点估计；本项目为独立实现，未复制其代码。G-Score
			以 AGPL-3.0 许可发布。估分只用于辅助判断，不是成绩承诺。
		</p>
	</div>

	<footer class="dialog-footer method-footer">
		<button type="button" class="btn-primary-editor" onclick={onclose}>知道了</button>
	</footer>
</Dialog>
