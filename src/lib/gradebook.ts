import type { AssessmentItem, Course } from './types';

const zhCollator = new Intl.Collator('zh-CN');

export function cloneItem(item: AssessmentItem): AssessmentItem {
	return { ...item, estimate: { ...item.estimate } };
}

export function cloneCourse(course: Course): Course {
	return { ...course, items: course.items.map(cloneItem) };
}

export function sumWeights(items: readonly AssessmentItem[]): number {
	return items.reduce((sum, item) => {
		const weight = Number(item.weight);
		return sum + (Number.isFinite(weight) && weight > 0 ? weight : 0);
	}, 0);
}

export function countItems(courses: readonly Course[]): number {
	return courses.reduce((sum, course) => sum + course.items.length, 0);
}

export function totalCredits(courses: readonly Course[]): number {
	return courses.reduce((sum, course) => sum + (Number(course.credits) || 0), 0);
}

/**
 * The gradebook has one fixed order: credits high to low, then course name A–Z
 * using Chinese pinyin collation. There is deliberately no user-controlled sort.
 */
export function sortCourses(courses: readonly Course[]): Course[] {
	return [...courses].sort((left, right) => {
		const creditDifference = Number(right.credits) - Number(left.credits);
		if (Math.abs(creditDifference) > 1e-9) return creditDifference;
		const nameDifference = zhCollator.compare(left.name, right.name);
		if (nameDifference !== 0) return nameDifference;
		return left.id.localeCompare(right.id);
	});
}
