import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

interface ExportedFile {
	app: string;
	version: number;
	courses: Array<{ name: string; items: unknown[] }>;
}

async function openApp(page: Page) {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: '课程成绩册' })).toBeVisible();
	await expect(page.locator('button.course-link')).toHaveCount(4);
}

function courseButton(page: Page, name: string) {
	return page.locator('button.course-link', { hasText: name });
}

test('renders the gradebook in fixed credit-then-name order', async ({ page }) => {
	await openApp(page);

	await expect(page.getByRole('button', { name: '添加课程' })).toBeEnabled();
	await expect(page.getByRole('columnheader', { name: '预测区间', exact: true })).toBeVisible();
	await expect(page.getByRole('columnheader', { name: '考核时间 / 地点 / DDL' })).toBeVisible();

	const names = await page
		.locator('button.course-link')
		.evaluateAll((buttons) =>
			buttons.map((button) => (button.textContent ?? '').replace('，点击编辑课程与分项', '').trim())
		);
	expect(names).toEqual([
		'概率论与数理统计',
		'数据结构与算法',
		'中国近现代史纲要',
		'大学英语（四）'
	]);

	await expect(page.locator('.course-credit')).toHaveText(['4 学分', '4 学分', '3 学分', '2 学分']);
	await expect(page.locator('.forecast-cell .fc-range')).toHaveCount(4);
	await expect(page.locator('.forecast-cell .fc-spark')).toHaveCount(4);
	await expect(page.locator('.forecast-cell .fc-stats')).toHaveCount(4);
	await expect(page.locator('.sheet-meta')).toContainText('4 门课程');
	await expect(page.locator('.sheet-meta')).toContainText('16 个考核分项');

	// The semester-level overview from the rejected direction must not return.
	await expect(page.getByText('学期加权预测')).toHaveCount(0);
	await expect(page.getByText('你的学期，一目了然')).toHaveCount(0);
	await expect(page.getByText('课程雷达')).toHaveCount(0);

	// Percent signs are rendered alongside each item's weight.
	await expect(page.locator('tbody').first().locator('.weight-cell')).toHaveText([
		'20%',
		'25%',
		'15%',
		'40%'
	]);
	await expect(page.locator('tbody').first().locator('.status')).toHaveText([
		'已公布',
		'已公布',
		'未完成',
		'未完成'
	]);
	const firstForecast = page.locator('tbody').first().locator('.forecast-cell');
	await expect(firstForecast.locator('.wlegend')).toHaveText('其中 45% 已公布');
	await expect(firstForecast.locator('.wbar')).toHaveAttribute(
		'aria-label',
		'权重拆分：已公布 45%，未公布 0%，未完成 55%'
	);
});

test('edits a course and converts an item from ungraded to published, then persists after reload', async ({
	page
}) => {
	await openApp(page);

	await courseButton(page, '概率论与数理统计').click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('heading', { name: '编辑课程' })).toBeVisible();

	await dialog.getByLabel('课程名称').fill('概率论与数理统计（荣誉）');
	await dialog.getByLabel('学分').fill('4.5');

	await dialog.getByRole('button', { name: '编辑分项：课程论文' }).click();
	await expect(dialog.getByRole('heading', { name: '编辑分项' })).toBeVisible();
	await dialog.locator('label.status-option.published').click();
	await expect(dialog.locator('label.status-option.published')).toHaveCSS(
		'background-color',
		'rgb(234, 242, 236)'
	);
	await expect(dialog.locator('label.status-option.upcoming')).not.toHaveCSS(
		'background-color',
		'rgb(237, 243, 246)'
	);
	await dialog.getByLabel('实际分数（0–100）').fill('88');
	await dialog.getByRole('button', { name: '保存分项' }).click();

	await expect(dialog.getByRole('heading', { name: '编辑课程' })).toBeVisible();
	const editedItem = dialog.locator('.editor-item').filter({ hasText: '课程论文' });
	await expect(editedItem.locator('.status')).toHaveText('已公布');
	await expect(editedItem).toContainText('分数 88.0');

	await dialog.getByRole('button', { name: '保存课程' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.locator('.toast')).toContainText('课程已保存');

	const firstCourse = page.locator('tbody').first();
	await expect(firstCourse.locator('.course-link')).toContainText('概率论与数理统计（荣誉）');
	await expect(firstCourse.locator('.course-credit')).toHaveText('4.5 学分');
	const tableItem = firstCourse.locator('tr').filter({ hasText: '课程论文' });
	await expect(tableItem.locator('.status')).toHaveText('已公布');
	await expect(tableItem.locator('.score')).toHaveText('88.0');
	await expect(page.locator('.sheet-meta')).toContainText('13.5 学分');

	// Published weight changes from 45% to 60%; the prediction cell stays live.
	await expect(firstCourse.locator('.wlegend')).toContainText('其中 60% 已公布');
	await expect(firstCourse.locator('.wbar')).toHaveAttribute(
		'aria-label',
		'权重拆分：已公布 60%，未公布 0%，未完成 40%'
	);

	await page.reload();
	await expect(page.locator('button.course-link')).toHaveCount(4);
	await expect(courseButton(page, '概率论与数理统计（荣誉）')).toBeVisible();
	const reloadedFirst = page.locator('tbody').first();
	await expect(reloadedFirst.locator('.course-credit')).toHaveText('4.5 学分');
	const reloadedItem = reloadedFirst.locator('tr').filter({ hasText: '课程论文' });
	await expect(reloadedItem.locator('.status')).toHaveText('已公布');
	await expect(reloadedItem.locator('.score')).toHaveText('88.0');
	await expect(reloadedFirst.locator('.wlegend')).toContainText('其中 60% 已公布');
});

test('adds a course and weighted items, validates estimates, and renders the new prediction', async ({
	page
}) => {
	await openApp(page);

	await page.getByRole('button', { name: '添加课程' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('heading', { name: '添加课程' })).toBeVisible();

	// Course name is required.
	await dialog.getByRole('button', { name: '保存课程' }).click();
	await expect(dialog.getByText('请输入课程名称。')).toBeVisible();

	await dialog.getByLabel('课程名称').fill('学术写作');
	await dialog.getByLabel('学分').fill('1.5');
	await dialog.getByRole('button', { name: '添加分项' }).click();
	await expect(dialog.getByRole('heading', { name: '添加分项' })).toBeVisible();

	// A new item needs a name and its estimate must be ordered.
	await dialog.getByRole('button', { name: '保存分项' }).click();
	await expect(dialog.getByText('请输入分项名称。')).toBeVisible();
	await dialog.getByLabel('分项名称').fill('课程论文');
	await dialog.getByLabel('权重（%）').fill('60');
	await dialog.getByLabel('保底 P15').fill('95');
	await dialog.getByLabel('预期 P50').fill('90');
	await dialog.getByLabel('冲高 P85').fill('85');
	await dialog.getByRole('button', { name: '保存分项' }).click();
	await expect(dialog.getByText('需满足 保底 ≤ 预期 ≤ 冲高。')).toBeVisible();

	await dialog.getByLabel('保底 P15').fill('82');
	await dialog.getByLabel('预期 P50').fill('88');
	await dialog.getByLabel('冲高 P85').fill('93');
	await dialog.getByLabel('考核时间 / DDL（可选）').fill('2030-01-10T23:59');
	await dialog.getByLabel('地点（可选）').fill('线上提交');
	await dialog.getByRole('button', { name: '保存分项' }).click();
	await expect(dialog.getByRole('heading', { name: '添加课程' })).toBeVisible();
	await expect(dialog.locator('.weight-note')).toContainText('还未满 100%');

	// A second, published item completes the weight and exercises the relative mode.
	await dialog.getByRole('button', { name: '添加分项' }).click();
	await dialog.getByLabel('分项名称').fill('出勤');
	await dialog.locator('label.status-option.published').click();
	await expect(dialog.locator('label.status-option.published')).toHaveCSS(
		'background-color',
		'rgb(234, 242, 236)'
	);
	await dialog.getByLabel('实际分数（0–100）').fill('90');
	await dialog.getByRole('button', { name: '保存分项' }).click();
	await expect(dialog.locator('.items-head')).not.toContainText('还未满 100%');
	await dialog.getByRole('button', { name: '保存课程' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);

	await expect(page.locator('button.course-link')).toHaveCount(5);
	const newCourse = page.locator('tbody').filter({ hasText: '学术写作' });
	await expect(newCourse.locator('.course-link')).toContainText('学术写作');
	await expect(newCourse.locator('.course-credit')).toHaveText('1.5 学分');
	await expect(newCourse.locator('.fc-range')).toHaveText(/^\d{2}\.\d–\d{2}\.\d$/);
	await expect(newCourse.locator('.wlegend')).toContainText('其中 40% 已公布');
	await expect(newCourse.locator('.wbar')).toHaveAttribute(
		'aria-label',
		'权重拆分：已公布 40%，未公布 0%，未完成 60%'
	);

	const paperRow = newCourse.locator('tr').filter({ hasText: '课程论文' });
	await expect(paperRow.locator('.est-score')).toContainText('88');
	await expect(paperRow.locator('.est-range')).toContainText('70%：82–93');
	await expect(paperRow.locator('.time-cell')).toContainText('线上提交');
	await expect(paperRow.locator('.time-cell')).toContainText('23:59');
});

test('exports JSON and imports a validated replacement with confirmation', async ({ page }) => {
	await openApp(page);

	const downloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: '导出课表' }).click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toMatch(/^coursepulse-\d{4}-\d{2}-\d{2}\.json$/);
	const downloadedPath = await download.path();
	expect(downloadedPath).toBeTruthy();
	const exported = JSON.parse(fs.readFileSync(downloadedPath, 'utf8')) as unknown as ExportedFile;
	expect(exported.app).toBe('coursepulse');
	expect(exported.version).toBe(1);
	expect(exported.courses).toHaveLength(4);
	expect(exported.courses[0].name).toBe('概率论与数理统计');
	expect(exported.courses[0].items).toHaveLength(4);

	const replacement = {
		app: 'coursepulse',
		version: 1,
		exportedAt: new Date().toISOString(),
		courses: [
			{
				id: 'imported-course',
				name: '导入测试课程',
				credits: 2,
				items: [
					{
						id: 'imported-item',
						name: '结课论文',
						weight: 100,
						status: 'upcoming',
						score: null,
						estimate: { low: 80, likely: 86, high: 92 },
						dueAt: null,
						location: ''
					}
				]
			}
		]
	};
	await page.locator('input[type=file]').setInputFiles({
		name: 'courses.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(replacement))
	});

	const importDialog = page.getByRole('dialog');
	await expect(importDialog).toBeVisible();
	await expect(importDialog).toContainText('将导入 1 门课程、1 个分项');
	await expect(importDialog).toContainText('替换当前的 4 门课程');
	await importDialog.getByRole('button', { name: '导入并替换' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.locator('button.course-link')).toHaveCount(1);
	await expect(page.locator('button.course-link')).toContainText('导入测试课程');
	await expect(page.locator('.course-credit')).toHaveText('2 学分');
	await expect(page.locator('.toast')).toContainText('已导入 1 门课程');

	// Invalid JSON is rejected without touching the current data.
	await page.locator('input[type=file]').setInputFiles({
		name: 'broken.json',
		mimeType: 'application/json',
		buffer: Buffer.from('{not-json')
	});
	await expect(page.locator('.toast.error')).toContainText('无法解析 JSON');
	await expect(page.locator('button.course-link')).toHaveCount(1);
	await expect(page.locator('button.course-link')).toContainText('导入测试课程');
});

test('deletes a course with confirmation and keeps the editor open when cancelled', async ({
	page
}) => {
	await openApp(page);

	await courseButton(page, '概率论与数理统计').click();
	const editor = page.getByRole('dialog');
	await expect(editor.getByRole('heading', { name: '编辑课程' })).toBeVisible();

	await editor.getByRole('button', { name: '删除课程' }).click();
	const confirmDialog = page.getByRole('dialog').filter({ hasText: '删除这门课程？' });
	await expect(confirmDialog).toBeVisible();
	await expect(confirmDialog).toContainText('4 个考核分项');

	await confirmDialog.getByRole('button', { name: '取消' }).click();
	await expect(page.getByRole('dialog').filter({ hasText: '删除这门课程？' })).toHaveCount(0);
	await expect(editor.getByRole('heading', { name: '编辑课程' })).toBeVisible();

	await editor.getByRole('button', { name: '删除课程' }).click();
	const secondConfirm = page.getByRole('dialog').filter({ hasText: '删除这门课程？' });
	await secondConfirm.getByRole('button', { name: '删除课程' }).click();
	await expect(page.locator('dialog[open]')).toHaveCount(0);
	await expect(page.locator('.toast')).toContainText('课程已删除');
	await expect(page.locator('button.course-link')).toHaveCount(3);
	await expect(courseButton(page, '概率论与数理统计')).toHaveCount(0);

	await page.reload();
	await expect(page.locator('button.course-link')).toHaveCount(3);
	await expect(courseButton(page, '概率论与数理统计')).toHaveCount(0);
});

test('shows the empty state after an empty import and can restore the sample courses', async ({
	page
}) => {
	await openApp(page);

	await page.locator('input[type=file]').setInputFiles({
		name: 'empty.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify({ app: 'coursepulse', version: 1, courses: [] }))
	});
	const importDialog = page.getByRole('dialog');
	await expect(importDialog).toContainText('这份文件里没有课程');
	await importDialog.getByRole('button', { name: '导入并替换' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 2, name: '还没有课程' })).toBeVisible();
	await expect(page.locator('.empty-state')).toBeVisible();
	await expect(page.getByRole('button', { name: '导出课表' })).toBeDisabled();

	await page.getByRole('button', { name: '载入示例数据' }).click();
	const resetDialog = page.getByRole('dialog').filter({ hasText: '载入示例数据？' });
	await resetDialog.getByRole('button', { name: '载入示例' }).click();
	await expect(page.locator('button.course-link')).toHaveCount(4);
	await expect(page.locator('.empty-state')).toHaveCount(0);
	await expect(page.locator('.toast')).toContainText('已载入示例课程');
});
