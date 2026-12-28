<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Dialog from './Dialog.svelte';
	import { cloneCourse, cloneItem, sumWeights } from '#lib/gradebook.ts';
	import { roundToOne, suggestEstimateFromItems } from '#lib/estimation.ts';
	import {
		formatCompact,
		formatDateTime,
		formatScore,
		formatWeight,
		toDateTimeLocalValue
	} from '#lib/format.ts';
	import { makeId } from '#lib/ids.ts';
	import {
		STATUSES,
		STATUS_LABELS,
		type AssessmentItem,
		type Course,
		type Estimate
	} from '#lib/types.ts';

	let {
		course,
		onclose,
		onsave,
		onrequestdelete
	}: {
		course: Course | null;
		onclose: () => void;
		onsave: (course: Course) => void;
		onrequestdelete: (courseId: string) => void;
	} = $props();

	interface CourseErrors {
		name?: string;
		credits?: string;
	}

	interface ItemErrors {
		name?: string;
		weight?: string;
		score?: string;
		estimate?: string;
		due?: string;
		location?: string;
	}

	function blankCourse(): Course {
		return { id: makeId('course'), name: '', credits: 3, items: [] };
	}

	const initialCourse = untrack(() => course);
	const isNewCourse = initialCourse === null;

	let draft = $state<Course>(initialCourse ? cloneCourse(initialCourse) : blankCourse());
	let mode = $state<'list' | 'form'>('list');
	let editingItemId = $state<string | null>(null);
	let editingIsNew = $state(false);
	let itemDraft = $state<AssessmentItem | null>(null);
	let dueLocal = $state('');
	let errors = $state<CourseErrors>({});
	let itemErrors = $state<ItemErrors>({});
	let courseNameInput = $state<HTMLInputElement>();
	let itemNameInput = $state<HTMLInputElement>();

	const totalWeight = $derived(sumWeights(draft.items));
	const weightMismatch = $derived(draft.items.length > 0 && Math.abs(totalWeight - 100) > 0.005);
	const suggestion = $derived.by(() =>
		suggestEstimateFromItems(draft.items, editingIsNew ? undefined : (editingItemId ?? undefined))
	);

	function remainingWeight(): number {
		const remaining = Math.round((100 - sumWeights(draft.items)) * 10) / 10;
		return remaining > 0 ? remaining : 10;
	}

	function blankItem(): AssessmentItem {
		const hint = suggestEstimateFromItems(draft.items);
		return {
			id: makeId('item'),
			name: '',
			weight: remainingWeight(),
			status: 'upcoming',
			score: null,
			estimate: { ...hint.estimate },
			dueAt: null,
			location: ''
		};
	}

	function hasErrors(value: CourseErrors | ItemErrors): boolean {
		return Object.values(value).some(Boolean);
	}

	async function focusCourseName() {
		await tick();
		courseNameInput?.focus();
	}

	async function openNewItem() {
		editingItemId = null;
		editingIsNew = true;
		itemErrors = {};
		itemDraft = blankItem();
		dueLocal = '';
		mode = 'form';
		await tick();
		itemNameInput?.focus();
	}

	async function openEditItem(item: AssessmentItem) {
		editingItemId = item.id;
		editingIsNew = false;
		itemErrors = {};
		itemDraft = cloneItem(item);
		dueLocal = toDateTimeLocalValue(item.dueAt);
		mode = 'form';
		await tick();
		itemNameInput?.focus();
	}

	function backToList() {
		mode = 'list';
		itemDraft = null;
		editingItemId = null;
		itemErrors = {};
		void focusCourseName();
	}

	function removeItem(itemId: string) {
		draft.items = draft.items.filter((item) => item.id !== itemId);
	}

	function applySuggestion() {
		if (!itemDraft) return;
		itemDraft.estimate = { ...suggestion.estimate };
	}

	function validNumbers(values: readonly unknown[]): boolean {
		return values.every((value) => Number.isFinite(Number(value)));
	}

	function normalizeEstimate(estimate: Estimate, fallback: Estimate): Estimate {
		const values = [Number(estimate.low), Number(estimate.likely), Number(estimate.high)];
		const valid =
			validNumbers(values) &&
			values.every((value) => value >= 0 && value <= 100) &&
			values[0] <= values[1] &&
			values[1] <= values[2];
		if (!valid) return { ...fallback };
		return {
			low: roundToOne(values[0]),
			likely: roundToOne(values[1]),
			high: roundToOne(values[2])
		};
	}

	function validateCourse(): CourseErrors {
		const next: CourseErrors = {};
		const name = draft.name.trim();
		const credits = Number(draft.credits);

		if (!name) next.name = '请输入课程名称。';
		else if (name.length > 80) next.name = '课程名称不能超过 80 个字。';

		if (!Number.isFinite(credits) || credits <= 0 || credits > 30) {
			next.credits = '学分需为大于 0 且不超过 30 的数字。';
		}
		return next;
	}

	function validateItem(): ItemErrors {
		const next: ItemErrors = {};
		if (!itemDraft) return next;

		const name = itemDraft.name.trim();
		const weight = Number(itemDraft.weight);
		if (!name) next.name = '请输入分项名称。';
		else if (name.length > 80) next.name = '分项名称不能超过 80 个字。';
		if (!Number.isFinite(weight) || weight <= 0 || weight > 100) {
			next.weight = '权重需为大于 0 且不超过 100 的数字。';
		}

		if (itemDraft.status === 'published') {
			const raw = itemDraft.score;
			const score = Number(raw);
			if (raw === null || raw === undefined || (raw as unknown) === '' || !Number.isFinite(score)) {
				next.score = '请输入 0–100 的实际分数。';
			} else if (score < 0 || score > 100) {
				next.score = '实际分数需在 0–100 之间。';
			}
		} else {
			const values = [
				Number(itemDraft.estimate.low),
				Number(itemDraft.estimate.likely),
				Number(itemDraft.estimate.high)
			];
			if (!values.every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) {
				next.estimate = '三个估计值都需在 0–100 之间。';
			} else if (!(values[0] <= values[1] && values[1] <= values[2])) {
				next.estimate = '需满足 保底 ≤ 预期 ≤ 冲高。';
			}
		}

		if (dueLocal) {
			const due = new Date(dueLocal);
			if (Number.isNaN(due.getTime())) next.due = '考核时间格式不正确。';
		}
		if (itemDraft.location.trim().length > 80) {
			next.location = '地点不能超过 80 个字。';
		}
		return next;
	}

	async function focusFirstItemError() {
		await tick();
		const order: Array<[keyof ItemErrors, string]> = [
			['name', 'item-name'],
			['weight', 'item-weight'],
			['score', 'item-score'],
			['estimate', 'item-est-low'],
			['due', 'item-due'],
			['location', 'item-location']
		];
		for (const [key, id] of order) {
			if (itemErrors[key]) {
				document.getElementById(id)?.focus();
				break;
			}
		}
	}

	async function handleSaveCourse() {
		errors = validateCourse();
		if (hasErrors(errors)) {
			await tick();
			if (errors.name) courseNameInput?.focus();
			else document.getElementById('course-credits')?.focus();
			return;
		}

		onsave({
			...draft,
			name: draft.name.trim(),
			credits: roundToOne(Number(draft.credits)),
			items: draft.items.map((item) => ({
				...item,
				name: item.name.trim(),
				weight: roundToOne(Number(item.weight)),
				score: item.status === 'published' ? roundToOne(Number(item.score)) : null,
				estimate: normalizeEstimate(item.estimate, suggestion.estimate),
				location: item.location.trim()
			}))
		});
	}

	async function handleSaveItem() {
		if (!itemDraft) return;
		itemErrors = validateItem();
		if (hasErrors(itemErrors)) {
			await focusFirstItemError();
			return;
		}

		const normalized: AssessmentItem = {
			...itemDraft,
			name: itemDraft.name.trim(),
			weight: roundToOne(Number(itemDraft.weight)),
			status: itemDraft.status,
			score: itemDraft.status === 'published' ? roundToOne(Number(itemDraft.score)) : null,
			estimate: normalizeEstimate(itemDraft.estimate, suggestion.estimate),
			dueAt: dueLocal ? new Date(dueLocal).toISOString() : null,
			location: itemDraft.location.trim()
		};

		if (editingIsNew) {
			draft.items = [...draft.items, normalized];
		} else {
			draft.items = draft.items.map((item) => (item.id === normalized.id ? normalized : item));
		}

		mode = 'list';
		itemDraft = null;
		editingItemId = null;
		itemErrors = {};
		void focusCourseName();
	}

	function clearNameError() {
		if (errors.name) errors.name = undefined;
	}

	function clearCreditError() {
		if (errors.credits) errors.credits = undefined;
	}
</script>

<Dialog
	titleId="course-editor-title"
	size="lg"
	closeOnBackdrop={false}
	initialFocus="#course-name"
	{onclose}
>
	<header class="dialog-header">
		<div>
			<h2 id="course-editor-title" class="dialog-title">
				{#if mode === 'form'}
					{editingIsNew ? '添加分项' : '编辑分项'}
				{:else}
					{isNewCourse ? '添加课程' : '编辑课程'}
				{/if}
			</h2>
			<p class="dialog-sub">
				{#if mode === 'form'}
					所属课程：{draft.name.trim() || '未命名课程'}
				{:else}
					只保留课程名称与学分；分项、权重、状态、预估和 DDL 都在这里管理。
				{/if}
			</p>
		</div>
		<button type="button" class="dialog-close" aria-label="关闭课程编辑" onclick={onclose}>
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

	{#if mode === 'list'}
		<form
			id="course-edit-form"
			class="dialog-body editor-body"
			novalidate
			onsubmit={(event) => {
				event.preventDefault();
				void handleSaveCourse();
			}}
		>
			<div class="course-fields">
				<label class="field">
					<span>课程名称</span>
					<input
						id="course-name"
						bind:this={courseNameInput}
						bind:value={draft.name}
						type="text"
						maxlength="80"
						placeholder="例如 概率论与数理统计"
						autocomplete="off"
						aria-invalid={errors.name ? 'true' : 'false'}
						aria-describedby={errors.name ? 'course-name-error' : undefined}
						oninput={clearNameError}
					/>
					{#if errors.name}
						<p class="field-error" id="course-name-error">{errors.name}</p>
					{/if}
				</label>
				<label class="field">
					<span>学分</span>
					<input
						id="course-credits"
						bind:value={draft.credits}
						type="number"
						min="0.5"
						max="30"
						step="0.5"
						inputmode="decimal"
						aria-invalid={errors.credits ? 'true' : 'false'}
						aria-describedby={errors.credits ? 'course-credits-error' : undefined}
						oninput={clearCreditError}
					/>
					{#if errors.credits}
						<p class="field-error" id="course-credits-error">{errors.credits}</p>
					{/if}
				</label>
			</div>

			<div class="items-head">
				<div>
					<h3>考核分项</h3>
					<p>
						{draft.items.length} 个分项&nbsp;&nbsp;·&nbsp;&nbsp;权重合计
						<span class={{ warn: weightMismatch }}>{formatCompact(totalWeight)}%</span>
					</p>
				</div>
				<span class="items-head-note">点击分项右侧图标编辑或移除</span>
			</div>

			{#if weightMismatch}
				<p class="weight-note">
					{#if totalWeight < 100}
						权重合计 {formatCompact(totalWeight)}%，还未满 100%。
					{:else}
						权重合计 {formatCompact(totalWeight)}%，超过了 100%。
					{/if}
					预测会按已设权重的相对比例折算，不需要为了保存而凑满 100%。
				</p>
			{/if}

			{#if draft.items.length === 0}
				<div class="items-empty">
					<p>还没有考核分项。</p>
					<button type="button" class="btn-outline" onclick={openNewItem}>
						＋ 添加第一个分项
					</button>
				</div>
			{:else}
				<ul class="editor-items">
					{#each draft.items as item (item.id)}
						<li class="editor-item">
							<div class="editor-item-main">
								<div class="editor-item-title">
									<span>{item.name}</span>
									<span class="status {item.status}">{STATUS_LABELS[item.status]}</span>
								</div>
								<div class="editor-item-meta">
									<span>权重 {formatWeight(item.weight)}%</span>
									{#if item.status === 'published'}
										<span>分数 {formatScore(item.score ?? 0)}</span>
									{:else}
										<span>
											预估 {formatCompact(item.estimate.likely)}（{formatCompact(
												item.estimate.low
											)}–{formatCompact(item.estimate.high)}）
										</span>
									{/if}
									{#if item.dueAt}
										<span>{formatDateTime(item.dueAt)}</span>
									{/if}
									{#if item.location}
										<span>{item.location}</span>
									{/if}
								</div>
							</div>
							<div class="editor-item-actions">
								<button
									type="button"
									class="icon-action"
									aria-label={`编辑分项：${item.name}`}
									title="编辑分项"
									onclick={() => openEditItem(item)}
								>
									<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
										<path
											d="M11.2 2.8a1.5 1.5 0 0 1 2.1 2.1L5.5 12.7l-3 .8.8-3 7.9-7.7Z"
											stroke="currentColor"
											stroke-width="1.2"
											stroke-linejoin="round"
										/>
									</svg>
								</button>
								<button
									type="button"
									class="icon-action danger"
									aria-label={`移除分项：${item.name}`}
									title="移除分项（保存课程后生效）"
									onclick={() => removeItem(item.id)}
								>
									<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
										<path
											d="M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.5 8h5l.5-8M6.8 7v3.2M9.2 7v3.2"
											stroke="currentColor"
											stroke-width="1.2"
											stroke-linecap="round"
											stroke-linejoin="round"
										/>
									</svg>
								</button>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</form>
	{:else if itemDraft}
		<form
			id="item-edit-form"
			class="dialog-body editor-body"
			novalidate
			onsubmit={(event) => {
				event.preventDefault();
				void handleSaveItem();
			}}
		>
			<div class="form-grid">
				<label class="field field-span">
					<span>分项名称</span>
					<input
						id="item-name"
						bind:this={itemNameInput}
						bind:value={itemDraft.name}
						type="text"
						maxlength="80"
						placeholder="例如 期末论文 / 期末考试"
						autocomplete="off"
						aria-invalid={itemErrors.name ? 'true' : 'false'}
						aria-describedby={itemErrors.name ? 'item-name-error' : undefined}
					/>
					{#if itemErrors.name}
						<p class="field-error" id="item-name-error">{itemErrors.name}</p>
					{/if}
				</label>

				<label class="field">
					<span>权重（%）</span>
					<input
						id="item-weight"
						bind:value={itemDraft.weight}
						type="number"
						min="0.1"
						max="100"
						step="0.1"
						inputmode="decimal"
						aria-invalid={itemErrors.weight ? 'true' : 'false'}
						aria-describedby={itemErrors.weight ? 'item-weight-error' : undefined}
					/>
					{#if itemErrors.weight}
						<p class="field-error" id="item-weight-error">{itemErrors.weight}</p>
					{/if}
				</label>

				<fieldset class="field status-field">
					<legend>状态</legend>
					<div class="status-options" role="radiogroup" aria-label="分项状态">
						{#each STATUSES as status (status)}
							<label
								class="status-option {status} {itemDraft.status === status ? 'is-checked' : ''}"
							>
								<input
									type="radio"
									name="item-status"
									value={status}
									bind:group={itemDraft.status}
								/>
								<i aria-hidden="true"></i>
								<span>{STATUS_LABELS[status]}</span>
							</label>
						{/each}
					</div>
				</fieldset>

				{#if itemDraft.status === 'published'}
					<label class="field field-span">
						<span>实际分数（0–100）</span>
						<input
							id="item-score"
							bind:value={itemDraft.score}
							type="number"
							min="0"
							max="100"
							step="0.1"
							inputmode="decimal"
							placeholder="例如 86.5"
							aria-invalid={itemErrors.score ? 'true' : 'false'}
							aria-describedby={itemErrors.score ? 'item-score-error' : undefined}
						/>
						{#if itemErrors.score}
							<p class="field-error" id="item-score-error">{itemErrors.score}</p>
						{/if}
					</label>
				{:else}
					<fieldset class="field field-span estimate-field">
						<legend>三点估计（0–100）</legend>
						<div class="estimate-grid">
							<label>
								<span>保底 P15</span>
								<input
									id="item-est-low"
									bind:value={itemDraft.estimate.low}
									type="number"
									min="0"
									max="100"
									step="0.1"
									inputmode="decimal"
									aria-invalid={itemErrors.estimate ? 'true' : 'false'}
								/>
							</label>
							<label>
								<span>预期 P50</span>
								<input
									id="item-est-likely"
									bind:value={itemDraft.estimate.likely}
									type="number"
									min="0"
									max="100"
									step="0.1"
									inputmode="decimal"
									aria-invalid={itemErrors.estimate ? 'true' : 'false'}
								/>
							</label>
							<label>
								<span>冲高 P85</span>
								<input
									id="item-est-high"
									bind:value={itemDraft.estimate.high}
									type="number"
									min="0"
									max="100"
									step="0.1"
									inputmode="decimal"
									aria-invalid={itemErrors.estimate ? 'true' : 'false'}
								/>
							</label>
						</div>
						{#if itemErrors.estimate}
							<p class="field-error" id="item-estimate-error">{itemErrors.estimate}</p>
						{/if}
						<div class="estimate-help">
							<span>保底到冲高之间是 70% 的大致范围；预期值作为中位数。</span>
							{#if suggestion.fromPublished}
								<button type="button" class="text-action" onclick={applySuggestion}>
									参考已公布成绩填入：{formatCompact(suggestion.estimate.low)} / {formatCompact(
										suggestion.estimate.likely
									)} / {formatCompact(suggestion.estimate.high)}
								</button>
							{/if}
						</div>
					</fieldset>
				{/if}

				<label class="field">
					<span>考核时间 / DDL（可选）</span>
					<input
						id="item-due"
						bind:value={dueLocal}
						type="datetime-local"
						aria-invalid={itemErrors.due ? 'true' : 'false'}
						aria-describedby={itemErrors.due ? 'item-due-error' : undefined}
					/>
					{#if itemErrors.due}
						<p class="field-error" id="item-due-error">{itemErrors.due}</p>
					{/if}
				</label>

				<label class="field">
					<span>地点（可选）</span>
					<input
						id="item-location"
						bind:value={itemDraft.location}
						type="text"
						maxlength="80"
						placeholder="如 理科楼 A302 / 线上提交"
						autocomplete="off"
						aria-invalid={itemErrors.location ? 'true' : 'false'}
						aria-describedby={itemErrors.location ? 'item-location-error' : undefined}
					/>
					{#if itemErrors.location}
						<p class="field-error" id="item-location-error">{itemErrors.location}</p>
					{/if}
				</label>
			</div>

			<p class="form-hint">
				大作业填写截止时间，考试填写开考时间。{itemDraft.status === 'published'
					? '已公布的分项直接使用实际分数。'
					: '未公布 / 未完成的分项会用三点估计参与本课程的预测。'}
			</p>
		</form>
	{/if}

	<footer class="dialog-footer editor-footer">
		{#if mode === 'list'}
			<div class="editor-footer-left">
				<button type="button" class="btn-outline" onclick={openNewItem}>＋ 添加分项</button>
				{#if !isNewCourse}
					<button type="button" class="btn-text-danger" onclick={() => onrequestdelete(draft.id)}>
						删除课程
					</button>
				{/if}
			</div>
			<div class="editor-footer-right">
				<button type="button" class="btn-ghost" onclick={onclose}>取消</button>
				<button type="submit" form="course-edit-form" class="btn-primary-editor"> 保存课程 </button>
			</div>
		{:else}
			<div class="editor-footer-left">
				<button type="button" class="btn-ghost" onclick={backToList}>← 返回课程</button>
			</div>
			<div class="editor-footer-right">
				<button type="submit" form="item-edit-form" class="btn-primary-editor"> 保存分项 </button>
			</div>
		{/if}
	</footer>
</Dialog>
