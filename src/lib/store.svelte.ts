import { browser } from '$app/env';
import { sortCourses } from './gradebook';
import { createSampleCourses } from './sample-data';
import { createEnvelope, validateCoursesValue } from './schema';
import type { Course } from './types';

const STORAGE_KEY = 'coursepulse:v1';

class CourseStore {
	courses = $state<Course[]>([]);
	hydrated = $state(false);
	storageError = $state(false);

	init(): void {
		if (!browser || this.hydrated) return;

		let loaded: Course[] | null = null;
		try {
			const raw = window.localStorage.getItem(STORAGE_KEY);
			if (raw) loaded = validateCoursesValue(JSON.parse(raw));
		} catch {
			loaded = null;
		}

		this.courses = sortCourses(loaded ?? createSampleCourses());
		this.hydrated = true;
		if (loaded === null) this.persist();
	}

	private persist(): boolean {
		if (!browser) return true;
		try {
			window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createEnvelope(this.courses)));
			this.storageError = false;
			return true;
		} catch {
			this.storageError = true;
			return false;
		}
	}

	upsertCourse(course: Course): boolean {
		const exists = this.courses.some((entry) => entry.id === course.id);
		this.courses = sortCourses(
			exists
				? this.courses.map((entry) => (entry.id === course.id ? course : entry))
				: [...this.courses, course]
		);
		return this.persist();
	}

	deleteCourse(courseId: string): boolean {
		this.courses = sortCourses(this.courses.filter((course) => course.id !== courseId));
		return this.persist();
	}

	replaceAll(courses: Course[]): boolean {
		this.courses = sortCourses(courses);
		return this.persist();
	}

	resetSample(): boolean {
		this.courses = sortCourses(createSampleCourses());
		return this.persist();
	}
}

export const courseStore = new CourseStore();
