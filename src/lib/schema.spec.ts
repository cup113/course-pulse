import { describe, expect, it } from 'vitest';
import { createEnvelope, parseImportText, validateCoursesValue } from './schema';
import { createSampleCourses } from './sample-data';

const now = new Date(2026, 11, 28, 12, 0, 0);

describe('createEnvelope', () => {
	it('wraps courses in a versioned export and clones them', () => {
		const courses = createSampleCourses(now);
		const envelope = createEnvelope(courses, now);
		expect(envelope.app).toBe('coursepulse');
		expect(envelope.version).toBe(1);
		expect(envelope.exportedAt).toBe(now.toISOString());
		expect(envelope.courses).toHaveLength(4);
		expect(envelope.courses[0]).not.toBe(courses[0]);
	});
});

describe('validateCoursesValue', () => {
	it('round-trips a sample export without losing data', () => {
		const courses = createSampleCourses(now);
		const parsed = validateCoursesValue(JSON.parse(JSON.stringify(createEnvelope(courses, now))));
		expect(parsed).toEqual(courses);
	});

	it('accepts a bare array and fills missing ids', () => {
		const parsed = validateCoursesValue([
			{
				name: '线性代数',
				credits: 3,
				items: [
					{
						name: '作业',
						weight: 30,
						status: 'published',
						score: 88
					}
				]
			}
		]);
		expect(parsed).toHaveLength(1);
		expect(parsed[0].id).toMatch(/^course-/);
		expect(parsed[0].items[0].id).toMatch(/^item-/);
		expect(parsed[0].items[0].score).toBe(88);
		expect(parsed[0].items[0].dueAt).toBeNull();
	});

	it('rounds scores and weights to one decimal and normalizes due dates', () => {
		const parsed = validateCoursesValue([
			{
				id: 'c',
				name: '课程',
				credits: 3.25,
				items: [
					{
						id: 'i',
						name: '考试',
						weight: 33.33,
						status: 'upcoming',
						score: 99,
						estimate: { low: 80.12, likely: 85.16, high: 90.14 },
						dueAt: '2027-01-08T09:00:00+08:00',
						location: ' A302 '
					}
				]
			}
		]);
		expect(parsed[0].credits).toBe(3.3);
		expect(parsed[0].items[0].weight).toBe(33.3);
		expect(parsed[0].items[0].score).toBeNull();
		expect(parsed[0].items[0].estimate).toEqual({ low: 80.1, likely: 85.2, high: 90.1 });
		expect(parsed[0].items[0].dueAt).toBe(new Date('2027-01-08T09:00:00+08:00').toISOString());
		expect(parsed[0].items[0].location).toBe('A302');
	});

	it.each([
		['not an envelope', null],
		['empty name', { courses: [{ name: ' ', credits: 2, items: [] }] }],
		['zero credits', { courses: [{ name: '课', credits: 0, items: [] }] }],
		[
			'zero weight',
			{
				courses: [
					{
						name: '课',
						credits: 2,
						items: [
							{
								name: '作业',
								weight: 0,
								status: 'upcoming',
								estimate: { low: 1, likely: 2, high: 3 }
							}
						]
					}
				]
			}
		],
		[
			'unknown status',
			{
				courses: [{ name: '课', credits: 2, items: [{ name: '作业', weight: 10, status: 'done' }] }]
			}
		],
		[
			'published without score',
			{
				courses: [
					{ name: '课', credits: 2, items: [{ name: '作业', weight: 10, status: 'published' }] }
				]
			}
		],
		[
			'unsorted estimate',
			{
				courses: [
					{
						name: '课',
						credits: 2,
						items: [
							{
								name: '作业',
								weight: 10,
								status: 'upcoming',
								estimate: { low: 90, likely: 80, high: 85 }
							}
						]
					}
				]
			}
		],
		[
			'ungraded without estimate',
			{
				courses: [
					{ name: '课', credits: 2, items: [{ name: '作业', weight: 10, status: 'pending' }] }
				]
			}
		],
		[
			'bad due date',
			{
				courses: [
					{
						name: '课',
						credits: 2,
						items: [
							{
								name: '作业',
								weight: 10,
								status: 'upcoming',
								estimate: { low: 1, likely: 2, high: 3 },
								dueAt: 'not-a-date'
							}
						]
					}
				]
			}
		],
		['unsupported version', { version: 2, courses: [] }]
	])('rejects %s', (_label, value) => {
		expect(() => validateCoursesValue(value)).toThrow();
	});
});

describe('parseImportText', () => {
	it('parses a valid exported file', () => {
		const envelope = createEnvelope(createSampleCourses(now), now);
		expect(parseImportText(JSON.stringify(envelope))).toHaveLength(4);
	});

	it('rejects invalid JSON, empty input and oversized files', () => {
		expect(() => parseImportText('{oops')).toThrow(/JSON/);
		expect(() => parseImportText('')).toThrow(/为空/);
		expect(() => parseImportText(' '.repeat(2_000_001))).toThrow(/过大/);
	});
});
