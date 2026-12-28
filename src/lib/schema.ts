import { makeId } from './ids';
import { cloneCourse } from './gradebook';
import type { AssessmentItem, ComponentStatus, Course, Estimate, ExportEnvelope } from './types';
import { STATUSES } from './types';

const MAX_CREDITS = 30;
const NAME_MAX_LENGTH = 80;
const LOCATION_MAX_LENGTH = 80;
const MAX_IMPORT_BYTES = 2_000_000;

function fail(message: string): never {
	throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function roundToOne(value: number): number {
	return Math.round(value * 10) / 10;
}

function readName(value: unknown, context: string): string {
	if (typeof value !== 'string' || value.trim().length === 0) {
		fail(`${context}：名称不能为空。`);
	}
	const name = value.trim();
	if (name.length > NAME_MAX_LENGTH) {
		fail(`${context}：名称不能超过 ${NAME_MAX_LENGTH} 个字。`);
	}
	return name;
}

function readId(value: unknown, used: Set<string>, prefix: string): string {
	if (typeof value === 'string' && value.trim().length > 0 && !used.has(value)) {
		used.add(value);
		return value;
	}
	const generated = makeId(prefix);
	used.add(generated);
	return generated;
}

function estimateFromScore(score: number): Estimate {
	return {
		low: roundToOne(Math.min(100, Math.max(0, score - 8))),
		likely: roundToOne(score),
		high: roundToOne(Math.min(100, Math.max(0, score + 6)))
	};
}

function readEstimate(
	value: unknown,
	status: ComponentStatus,
	score: number | null,
	context: string
): Estimate {
	if (isRecord(value)) {
		const raw = [value.low, value.likely, value.high];
		const numeric = raw.map((entry) => (typeof entry === 'number' ? entry : Number.NaN));
		const validNumbers = numeric.every((entry) => Number.isFinite(entry));
		const validRange = validNumbers && numeric.every((entry) => entry >= 0 && entry <= 100);
		const ordered = validNumbers && numeric[0] <= numeric[1] && numeric[1] <= numeric[2];
		if (!validRange) {
			fail(`${context}：三点估计都需在 0–100 之间。`);
		}
		if (!ordered) {
			fail(`${context}：三点估计需满足 保底 ≤ 预期 ≤ 冲高。`);
		}
		return {
			low: roundToOne(numeric[0]),
			likely: roundToOne(numeric[1]),
			high: roundToOne(numeric[2])
		};
	}

	if (status === 'published' && score !== null) {
		return estimateFromScore(score);
	}
	fail(`${context}：未公布 / 未完成的分项缺少有效的三点估计。`);
}

function readItem(raw: unknown, context: string, usedIds: Set<string>): AssessmentItem {
	if (!isRecord(raw)) fail(`${context}格式不正确。`);

	const name = readName(raw.name, context);
	const label = `${context}（${name}）`;
	const weight = typeof raw.weight === 'number' ? raw.weight : Number.NaN;
	if (!Number.isFinite(weight) || weight <= 0 || weight > 100) {
		fail(`${label}：权重需为大于 0 且不超过 100 的数字。`);
	}

	if (typeof raw.status !== 'string' || !statusesInclude(raw.status)) {
		fail(`${label}：状态必须是“已公布”“未公布”或“未完成”。`);
	}
	const status = raw.status;

	let score: number | null = null;
	if (status === 'published') {
		const rawScore = typeof raw.score === 'number' ? raw.score : Number.NaN;
		if (!Number.isFinite(rawScore) || rawScore < 0 || rawScore > 100) {
			fail(`${label}：已公布的分项需要 0–100 的实际分数。`);
		}
		score = roundToOne(rawScore);
	}

	let dueAt: string | null = null;
	if (raw.dueAt !== null && raw.dueAt !== undefined && raw.dueAt !== '') {
		if (typeof raw.dueAt !== 'string') fail(`${label}：考核时间格式不正确。`);
		const parsed = new Date(raw.dueAt);
		if (Number.isNaN(parsed.getTime())) fail(`${label}：考核时间格式不正确。`);
		dueAt = parsed.toISOString();
	}

	let location = '';
	if (raw.location !== null && raw.location !== undefined) {
		if (typeof raw.location !== 'string') fail(`${label}：地点格式不正确。`);
		location = raw.location.trim();
		if (location.length > LOCATION_MAX_LENGTH) {
			fail(`${label}：地点不能超过 ${LOCATION_MAX_LENGTH} 个字。`);
		}
	}

	return {
		id: readId(raw.id, usedIds, 'item'),
		name,
		weight: roundToOne(weight),
		status,
		score,
		estimate: readEstimate(raw.estimate, status, score, label),
		dueAt,
		location
	};
}

function statusesInclude(value: string): value is ComponentStatus {
	return (STATUSES as readonly string[]).includes(value);
}

/**
 * Validate and normalize data from localStorage or an import file. The input
 * may be a bare course array or a CoursePulse export envelope.
 */
export function validateCoursesValue(value: unknown): Course[] {
	let rawCourses: unknown[];

	if (Array.isArray(value)) {
		rawCourses = value;
	} else if (isRecord(value) && Array.isArray(value.courses)) {
		if (value.version !== undefined && value.version !== 1) {
			fail('不支持的数据版本，仅支持 version 1。');
		}
		rawCourses = value.courses;
	} else {
		fail('文件格式不正确：缺少 courses 数组。');
	}

	const courses: Course[] = [];
	const courseIds = new Set<string>();

	rawCourses.forEach((rawCourse, courseIndex) => {
		const context = `第 ${courseIndex + 1} 门课程`;
		if (!isRecord(rawCourse)) fail(`${context}格式不正确。`);

		const name = readName(rawCourse.name, context);
		const label = `${context}（${name}）`;
		const credits = typeof rawCourse.credits === 'number' ? rawCourse.credits : Number.NaN;
		if (!Number.isFinite(credits) || credits <= 0 || credits > MAX_CREDITS) {
			fail(`${label}：学分需为大于 0 且不超过 ${MAX_CREDITS} 的数字。`);
		}

		const rawItems = rawCourse.items ?? [];
		if (!Array.isArray(rawItems)) fail(`${label}：items 必须是数组。`);
		const itemIds = new Set<string>();
		const items = rawItems.map((rawItem, itemIndex) =>
			readItem(rawItem, `${label} 第 ${itemIndex + 1} 个分项`, itemIds)
		);

		courses.push({
			id: readId(rawCourse.id, courseIds, 'course'),
			name,
			credits: roundToOne(credits),
			items
		});
	});

	return courses;
}

export function parseImportText(text: string): Course[] {
	if (text.length > MAX_IMPORT_BYTES) {
		fail('导入文件过大（最大 2 MB）。');
	}
	if (text.trim().length === 0) fail('文件内容为空。');

	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		fail('无法解析 JSON：请确认选择了 CoursePulse 导出的 .json 文件。');
	}
	return validateCoursesValue(parsed);
}

export function createEnvelope(courses: readonly Course[], now = new Date()): ExportEnvelope {
	return {
		app: 'coursepulse',
		version: 1,
		exportedAt: now.toISOString(),
		courses: courses.map(cloneCourse)
	};
}
