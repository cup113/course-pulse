import { chromium } from 'playwright';

const baseUrl = process.env.QA_BASE_URL ?? 'http://localhost:4173';
const browser = await chromium.launch({ channel: 'msedge', headless: true });

async function openContext(viewport) {
	const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
	const page = await context.newPage();
	const failures = [];
	page.on('pageerror', (error) => failures.push(`pageerror: ${error.message}`));
	page.on('console', (message) => {
		if (message.type() === 'error') failures.push(`console: ${message.text()}`);
	});
	await page.goto(baseUrl, { waitUntil: 'networkidle' });
	await page.locator('button.course-link').first().waitFor();
	return { context, page, failures };
}

{
	const { context, page, failures } = await openContext({ width: 1440, height: 1000 });
	await page.screenshot({ path: 'design/app-desktop.png', fullPage: true });
	await page.locator('button.course-link', { hasText: '概率论与数理统计' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('heading', { name: '编辑课程' }).waitFor();
	await page.waitForTimeout(150);
	await page.screenshot({ path: 'design/app-editor-list.png' });
	await dialog.getByRole('button', { name: '编辑分项：课程论文' }).click();
	await dialog.getByRole('heading', { name: '编辑分项' }).waitFor();
	await page.waitForTimeout(150);
	await page.screenshot({ path: 'design/app-editor-form.png' });
	await dialog.getByRole('button', { name: '关闭课程编辑' }).click();
	await page.getByRole('dialog').waitFor({ state: 'detached' });
	await page.getByRole('button', { name: /查看估算方法/ }).click();
	await page.getByRole('heading', { name: '估分方法' }).waitFor();
	await page.waitForTimeout(150);
	await page.screenshot({ path: 'design/app-method.png' });
	if (failures.length) throw new Error(failures.join('\n'));
	await context.close();
}

{
	const { context, page, failures } = await openContext({ width: 390, height: 844 });
	await page.screenshot({ path: 'design/app-mobile.png', fullPage: true });
	await page.locator('button.course-link', { hasText: '概率论与数理统计' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('heading', { name: '编辑课程' }).waitFor();
	await page.waitForTimeout(150);
	await page.screenshot({ path: 'design/app-editor-mobile-list.png' });
	await dialog.getByRole('button', { name: '添加分项' }).click();
	await dialog.getByRole('heading', { name: '添加分项' }).waitFor();
	await page.waitForTimeout(150);
	await page.screenshot({ path: 'design/app-editor-mobile-form.png' });
	if (failures.length) throw new Error(failures.join('\n'));
	await context.close();
}

{
	const { context, page, failures } = await openContext({ width: 360, height: 800 });
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	if (overflow > 0) failures.push(`page overflows horizontally by ${overflow}px`);
	await page.screenshot({ path: 'design/app-mobile-360.png', fullPage: true });
	await page.locator('button.course-link', { hasText: '概率论与数理统计' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('heading', { name: '编辑课程' }).waitFor();
	await dialog.getByRole('button', { name: '添加分项' }).click();
	await dialog.getByRole('heading', { name: '添加分项' }).waitFor();
	await page.waitForTimeout(150);
	await page.screenshot({ path: 'design/app-editor-mobile-360-form.png' });
	if (failures.length) throw new Error(failures.join('\n'));
	await context.close();
}

await browser.close();
process.stdout.write('Captured QA screenshots in design/\n');
