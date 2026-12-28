<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import CourseEditor from '#lib/components/CourseEditor.svelte';
	import ForecastCell from '#lib/components/ForecastCell.svelte';
	import MethodDialog from '#lib/components/MethodDialog.svelte';
	import TimeCell from '#lib/components/TimeCell.svelte';
	import { predictCourse } from '#lib/estimation.ts';
	import { formatCompact, formatCredits, formatScore, formatWeight } from '#lib/format.ts';
	import { countItems, sortCourses, totalCredits } from '#lib/gradebook.ts';
	import { createEnvelope, parseImportText } from '#lib/schema.ts';
	import { courseStore } from '#lib/store.svelte.ts';
	import { STATUS_LABELS, type Course } from '#lib/types.ts';

	interface ConfirmRequest {
		title: string;
		message: string;
		confirmLabel: string;
		onconfirm: () => void;
	}

	interface ToastMessage {
		id: number;
		message: string;
		tone: 'success' | 'error';
	}

	let editor = $state<{ course: Course | null } | null>(null);
	let confirm = $state<ConfirmRequest | null>(null);
	let methodOpen = $state(false);
	let toast = $state<ToastMessage | null>(null);
	let fileInput = $state<HTMLInputElement>();
	let toastTimer: ReturnType<typeof setTimeout> | undefined;

	const hydrated = $derived(courseStore.hydrated);
	const sortedCourses = $derived(sortCourses(courseStore.courses));
	const predictions = $derived(
		new Map(sortedCourses.map((course) => [course.id, predictCourse(course)]))
	);
	const itemCount = $derived(countItems(sortedCourses));
	const credits = $derived(totalCredits(sortedCourses));

	onMount(() => {
		courseStore.init();
		if (courseStore.storageError) {
			notify('已载入数据，但本地存储不可用；请用“导出”备份。', 'error');
		}
	});

	onDestroy(() => {
		if (toastTimer) clearTimeout(toastTimer);
	});

	function notify(message: string, tone: 'success' | 'error' = 'success') {
		if (toastTimer) clearTimeout(toastTimer);
		const id = Date.now();
		toast = { id, message, tone };
		toastTimer = setTimeout(
			() => {
				if (toast?.id === id) toast = null;
			},
			tone === 'error' ? 5600 : 2800
		);
	}

	function openCreateCourse() {
		if (!hydrated) return;
		editor = { course: null };
	}

	function openCourse(course: Course) {
		editor = { course };
	}

	function handleSaveCourse(course: Course) {
		const persisted = courseStore.upsertCourse(course);
		editor = null;
		notify(
			persisted ? '课程已保存。' : '课程已更新，但本地存储不可用，请导出备份。',
			persisted ? 'success' : 'error'
		);
	}

	function requestDeleteCourse(courseId: string) {
		const course = courseStore.courses.find((entry) => entry.id === courseId);
		if (!course) return;
		confirm = {
			title: '删除这门课程？',
			message: `《${course.name}》以及其中的 ${course.items.length} 个考核分项会被删除，且无法恢复。`,
			confirmLabel: '删除课程',
			onconfirm: () => {
				const persisted = courseStore.deleteCourse(courseId);
				editor = null;
				notify(
					persisted ? '课程已删除。' : '课程已删除，但本地存储不可用，请导出备份。',
					persisted ? 'success' : 'error'
				);
			}
		};
	}

	function requestResetSample() {
		confirm = {
			title: '载入示例数据？',
			message:
				'会载入四门示例课程和 16 个考核分项，方便你先体验表格、预估和 DDL。之后可以随时改成自己的课程。',
			confirmLabel: '载入示例',
			onconfirm: () => {
				const persisted = courseStore.resetSample();
				notify(
					persisted ? '已载入示例课程。' : '已载入示例课程，但本地存储不可用。',
					persisted ? 'success' : 'error'
				);
			}
		};
	}

	function handleImportClick() {
		fileInput?.click();
	}

	async function handleFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;

		try {
			if (file.size > 2_000_000) throw new Error('导入文件过大（最大 2 MB）。');
			const text = await file.text();
			const courses = parseImportText(text);
			confirm = {
				title: '导入课程数据？',
				message:
					courses.length === 0
						? `这份文件里没有课程。继续会清空当前的 ${courseStore.courses.length} 门课程。`
						: `将导入 ${courses.length} 门课程、${countItems(courses)} 个分项，并替换当前的 ${courseStore.courses.length} 门课程。导入前建议先导出备份。`,
				confirmLabel: '导入并替换',
				onconfirm: () => {
					const persisted = courseStore.replaceAll(courses);
					notify(
						persisted
							? `已导入 ${courses.length} 门课程。`
							: '已导入课程，但本地存储不可用，请导出备份。',
						persisted ? 'success' : 'error'
					);
				}
			};
		} catch (error) {
			notify(error instanceof Error ? error.message : '导入失败，请检查文件。', 'error');
		}
	}

	function handleExport() {
		if (sortedCourses.length === 0) {
			notify('还没有可以导出的课程。', 'error');
			return;
		}
		try {
			const payload = createEnvelope(sortedCourses);
			const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			const anchor = document.createElement('a');
			anchor.href = url;
			anchor.download = `coursepulse-${new Date().toISOString().slice(0, 10)}.json`;
			document.body.appendChild(anchor);
			anchor.click();
			anchor.remove();
			setTimeout(() => URL.revokeObjectURL(url), 0);
			notify(`已导出 ${sortedCourses.length} 门课程。`);
		} catch {
			notify('导出失败，请稍后重试。', 'error');
		}
	}
</script>

<svelte:head>
	<title>CoursePulse · 课程成绩册</title>
	<meta
		name="description"
		content="按课程记录考核分项、权重、成绩与 DDL，用三点估计和 Monte Carlo 模拟每门课的分数区间。"
	/>
</svelte:head>

<div class="shell">
	<header class="topbar">
		<div class="brand" aria-label="CoursePulse 课脉">
			<span class="brand-mark" aria-hidden="true">
				<svg width="21" height="21" viewBox="0 0 22 22" fill="none">
					<path
						d="M2.5 11.5h4l2-5 3.2 9 2.2-5.5h5.6"
						stroke="#d5e884"
						stroke-width="1.8"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
			</span>
			<span class="brand-name">CoursePulse<span>课脉</span></span>
		</div>

		<div class="top-actions">
			<input
				bind:this={fileInput}
				class="sr-only"
				type="file"
				accept="application/json,.json"
				tabindex="-1"
				aria-hidden="true"
				onchange={handleFileChange}
			/>
			<button
				type="button"
				class="top-link"
				aria-label="导入课表"
				title="导入课程 JSON"
				disabled={!hydrated}
				onclick={handleImportClick}
			>
				<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
					<path
						d="M8 2v8m0 0 3-3m-3 3L5 7M3 11.5v1.2a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1.2"
						stroke="currentColor"
						stroke-width="1.3"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				<span class="label">导入</span>
			</button>
			<button
				type="button"
				class="top-link"
				aria-label="导出课表"
				title="导出课程 JSON"
				disabled={!hydrated || sortedCourses.length === 0}
				onclick={handleExport}
			>
				<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
					<path
						d="M8 10V2m0 0 3 3M8 2 5 5M3 11.5v1.2a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1.2"
						stroke="currentColor"
						stroke-width="1.3"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
				<span class="label">导出</span>
			</button>
			<button type="button" class="btn-primary" disabled={!hydrated} onclick={openCreateCourse}>
				<svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
					<path
						d="M7 2v10M2 7h10"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
					/>
				</svg>
				添加课程
			</button>
		</div>
	</header>

	<main>
		<section class="sheet" aria-label="课程成绩册">
			<div class="sheet-top">
				<h1 class="sheet-title">课程成绩册</h1>
				{#if hydrated && sortedCourses.length > 0}
					<div class="sheet-meta">
						<b>{sortedCourses.length}</b> 门课程&nbsp;&nbsp;·&nbsp;&nbsp;<b>
							{formatCredits(credits)}
						</b>
						学分&nbsp;&nbsp;·&nbsp;&nbsp;<b>{itemCount}</b> 个考核分项
					</div>
				{/if}
			</div>

			{#if !hydrated}
				<div class="sheet-loading" role="status">正在载入成绩册…</div>
			{:else if sortedCourses.length === 0}
				<div class="empty-state">
					<div class="empty-state-mark" aria-hidden="true">
						<svg width="20" height="20" viewBox="0 0 22 22" fill="none">
							<path
								d="M2.5 11.5h4l2-5 3.2 9 2.2-5.5h5.6"
								stroke="currentColor"
								stroke-width="1.8"
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						</svg>
					</div>
					<h2>还没有课程</h2>
					<p>
						添加第一门课程，记录考核分项、权重和
						DDL。未公布或未完成的分项可以用三点估计算出最终分数区间。
					</p>
					<div class="empty-actions">
						<button type="button" class="btn-primary-editor" onclick={openCreateCourse}>
							＋ 添加第一门课程
						</button>
						<button type="button" class="btn-outline" onclick={requestResetSample}>
							载入示例数据
						</button>
					</div>
				</div>
			{:else}
				<div class="mobile-hint">
					<span>左右滑动查看完整表格 →</span><span>课程列固定</span>
				</div>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div class="table-wrap" tabindex="0" aria-label="课程分项表，可横向滚动">
					<table>
						<colgroup>
							<col class="c-course" />
							<col class="c-forecast" />
							<col class="c-item" />
							<col class="c-weight" />
							<col class="c-status" />
							<col class="c-score" />
							<col class="c-time" />
						</colgroup>
						<thead>
							<tr>
								<th scope="col">课程 / 学分</th>
								<th scope="col">预测区间</th>
								<th scope="col">考核分项</th>
								<th scope="col" class="r">权重</th>
								<th scope="col">状态</th>
								<th scope="col" class="r">分数 / 70% 预估</th>
								<th scope="col">考核时间 / 地点 / DDL</th>
							</tr>
						</thead>

						{#each sortedCourses as course, courseIndex (course.id)}
							<tbody>
								{#if course.items.length === 0}
									<tr>
										<th class="course-cell" scope="rowgroup">
											<button
												type="button"
												class="course-link"
												title="点击编辑课程与分项"
												onclick={() => openCourse(course)}
											>
												{course.name}<span class="sr-only">，点击编辑课程与分项</span>
											</button>
											<div class="course-credit">{formatCredits(course.credits)} 学分</div>
										</th>
										<td class="forecast-cell">
											<ForecastCell
												prediction={predictions.get(course.id)!}
												sparkId={`spark-${courseIndex}`}
											/>
										</td>
										<td class="empty-items-cell" colspan="5">
											还没有考核分项。点击课程名，在编辑窗口里添加。
										</td>
									</tr>
								{:else}
									{#each course.items as item, itemIndex (item.id)}
										<tr>
											{#if itemIndex === 0}
												<th class="course-cell" scope="rowgroup" rowspan={course.items.length}>
													<button
														type="button"
														class="course-link"
														title="点击编辑课程与分项"
														onclick={() => openCourse(course)}
													>
														{course.name}<span class="sr-only">，点击编辑课程与分项</span>
													</button>
													<div class="course-credit">
														{formatCredits(course.credits)} 学分
													</div>
												</th>
												<td class="forecast-cell" rowspan={course.items.length}>
													<ForecastCell
														prediction={predictions.get(course.id)!}
														sparkId={`spark-${courseIndex}`}
													/>
												</td>
											{/if}
											<td class="item-cell">{item.name}</td>
											<td class="weight-cell">{formatWeight(item.weight)}%</td>
											<td class="status-cell">
												<span class="status {item.status}">{STATUS_LABELS[item.status]}</span>
											</td>
											<td class="score-cell">
												{#if item.status === 'published'}
													<span class="score">{formatScore(item.score ?? 0)}</span>
												{:else}
													<span class="est-score">≈ {formatCompact(item.estimate.likely)}</span>
													<span class="est-range">
														70%：{formatCompact(item.estimate.low)}–{formatCompact(
															item.estimate.high
														)}
													</span>
												{/if}
											</td>
											<td class="time-cell">
												<TimeCell {item} />
											</td>
										</tr>
									{/each}
								{/if}
							</tbody>
						{/each}
					</table>
				</div>
			{/if}
		</section>

		<section class="method" aria-label="估算方法说明">
			<span class="method-icon" aria-hidden="true">≈</span>
			<div class="method-copy">
				<b>估分怎么来的</b>
				未公布 / 未完成的分项按 P15、P50、P85 三点估计，每门课做 20,000 次模拟：主区间为 70%（P15–P85），P1
				/ 中位 / P99 为尾部参考。估分是参考，不是承诺。
			</div>
			<button type="button" class="method-link" onclick={() => (methodOpen = true)}>
				查看估算方法 ↗
			</button>
		</section>
	</main>

	<footer class="footer">
		<span><b>CoursePulse</b> · 把每一分算清楚。</span>
		<span><i></i>数据只保存在这台设备，可用导入 / 导出手动备份</span>
	</footer>
</div>

{#if editor}
	<CourseEditor
		course={editor.course}
		onclose={() => (editor = null)}
		onsave={handleSaveCourse}
		onrequestdelete={requestDeleteCourse}
	/>
{/if}

{#if methodOpen}
	<MethodDialog onclose={() => (methodOpen = false)} />
{/if}

{#if confirm}
	<ConfirmDialog
		title={confirm.title}
		message={confirm.message}
		confirmLabel={confirm.confirmLabel}
		onconfirm={confirm.onconfirm}
		onclose={() => (confirm = null)}
	/>
{/if}

{#if toast}
	<div
		class="toast {toast.tone}"
		role={toast.tone === 'error' ? 'alert' : 'status'}
		aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
	>
		{#if toast.tone === 'success'}
			<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
				<path
					d="m3 8.4 3.2 3.1L13 4.8"
					stroke="currentColor"
					stroke-width="1.7"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		{:else}
			<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
				<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.4" />
				<path
					d="M8 4.6v4.2M8 11.2v.2"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</svg>
		{/if}
		<span>{toast.message}</span>
	</div>
{/if}
