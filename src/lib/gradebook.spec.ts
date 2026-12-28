import { describe, expect, it } from 'vitest';
import { cloneCourse, sortCourses, sumWeights } from './gradebook';
import { createSampleCourses } from './sample-data';
import type { Course } from './types';

function bareCourse(id: string, name: string, credits: number): Course {
	return { id, name, credits, items: [] };
}

describe('sortCourses', () => {
	it('sorts the sample semester by credits descending, then by Chinese course name', () => {
		const sorted = sortCourses(createSampleCourses(new Date(2026, 11, 28)));
		expect(sorted.map((course) => course.name)).toEqual([
			'概率论与数理统计',
			'数据结构与算法',
			'中国近现代史纲要',
			'大学英语（四）'
		]);
	});

	it('uses course-name pinyin order inside the same credit bucket', () => {
		const sorted = sortCourses([
			bareCourse('z', '中国近现代史纲要', 2),
			bareCourse('d', '大学英语（四）', 2),
			bareCourse('b', '编译原理', 4),
			bareCourse('a', '操作系统', 4)
		]);
		expect(sorted.map((course) => course.name)).toEqual([
			'编译原理',
			'操作系统',
			'大学英语（四）',
			'中国近现代史纲要'
		]);
	});

	it('does not mutate the input array', () => {
		const courses = [bareCourse('a', 'A', 2), bareCourse('b', 'B', 4)];
		sortCourses(courses);
		expect(courses.map((course) => course.id)).toEqual(['a', 'b']);
	});
});

describe('gradebook helpers', () => {
	it('clones courses deeply enough to edit estimates independently', () => {
		const original = createSampleCourses(new Date(2026, 11, 28))[0];
		const copy = cloneCourse(original);
		copy.items[2].estimate.low = 1;
		expect(original.items[2].estimate.low).not.toBe(1);
		expect(copy.items[0]).not.toBe(original.items[0]);
	});

	it('sums positive weights', () => {
		const sample = createSampleCourses(new Date(2026, 11, 28))[0];
		expect(sumWeights(sample.items)).toBe(100);
		expect(sumWeights([])).toBe(0);
	});
});
