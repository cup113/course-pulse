import type { AssessmentItem, ComponentStatus, Course, Estimate } from './types';
import { clamp, roundToOne } from './estimation';

interface ItemSeed {
	id: string;
	name: string;
	weight: number;
	status: ComponentStatus;
	score: number | null;
	estimate: Estimate;
	dayOffset?: number;
	hour?: number;
	minute?: number;
	location?: string;
}

function estimateForScore(score: number): Estimate {
	return {
		low: roundToOne(clamp(score - 8, 0, 100)),
		likely: roundToOne(score),
		high: roundToOne(clamp(score + 6, 0, 100))
	};
}

function buildItem(seed: ItemSeed, now: Date): AssessmentItem {
	const due =
		typeof seed.dayOffset === 'number'
			? new Date(
					now.getFullYear(),
					now.getMonth(),
					now.getDate() + seed.dayOffset,
					seed.hour ?? 23,
					seed.minute ?? 59,
					0,
					0
				)
			: null;

	return {
		id: seed.id,
		name: seed.name,
		weight: seed.weight,
		status: seed.status,
		score: seed.score,
		estimate: seed.estimate,
		dueAt: due ? due.toISOString() : null,
		location: seed.location ?? ''
	};
}

function course(id: string, name: string, credits: number, seeds: ItemSeed[], now: Date): Course {
	return { id, name, credits, items: seeds.map((seed) => buildItem(seed, now)) };
}

/**
 * A realistic four-course semester used on first launch. Deadlines are created
 * relative to the day the sample is loaded, so the "接下来" experience stays useful.
 */
export function createSampleCourses(now = new Date()): Course[] {
	return [
		course(
			'course-probability',
			'概率论与数理统计',
			4,
			[
				{
					id: 'prob-hw',
					name: '平时作业',
					weight: 20,
					status: 'published',
					score: 92,
					estimate: estimateForScore(92)
				},
				{
					id: 'prob-midterm',
					name: '期中测验',
					weight: 25,
					status: 'published',
					score: 84.5,
					estimate: estimateForScore(84.5)
				},
				{
					id: 'prob-paper',
					name: '课程论文',
					weight: 15,
					status: 'upcoming',
					score: null,
					estimate: { low: 78, likely: 86, high: 91 },
					dayOffset: 2,
					hour: 23,
					minute: 59,
					location: '线上提交'
				},
				{
					id: 'prob-final',
					name: '期末考试',
					weight: 40,
					status: 'upcoming',
					score: null,
					estimate: { low: 80, likely: 85, high: 90 },
					dayOffset: 11,
					hour: 9,
					minute: 0,
					location: '理科楼 A302'
				}
			],
			now
		),
		course(
			'course-data-structures',
			'数据结构与算法',
			4,
			[
				{
					id: 'ds-homework',
					name: '编程作业',
					weight: 20,
					status: 'published',
					score: 95,
					estimate: estimateForScore(95)
				},
				{
					id: 'ds-midproject',
					name: '期中项目',
					weight: 25,
					status: 'published',
					score: 82,
					estimate: estimateForScore(82)
				},
				{
					id: 'ds-project',
					name: '课程设计',
					weight: 25,
					status: 'upcoming',
					score: null,
					estimate: { low: 72, likely: 80, high: 87 },
					dayOffset: 9,
					hour: 23,
					minute: 59,
					location: '线上提交'
				},
				{
					id: 'ds-final',
					name: '期末考试',
					weight: 30,
					status: 'pending',
					score: null,
					estimate: { low: 70, likely: 78, high: 84 }
				}
			],
			now
		),
		course(
			'course-history',
			'中国近现代史纲要',
			3,
			[
				{
					id: 'history-report',
					name: '读书报告',
					weight: 20,
					status: 'published',
					score: 90,
					estimate: estimateForScore(90)
				},
				{
					id: 'history-presentation',
					name: '小组展示',
					weight: 20,
					status: 'pending',
					score: null,
					estimate: { low: 85, likely: 89, high: 92 }
				},
				{
					id: 'history-paper',
					name: '期末论文',
					weight: 30,
					status: 'upcoming',
					score: null,
					estimate: { low: 82, likely: 88, high: 93 },
					dayOffset: 11,
					hour: 23,
					minute: 59,
					location: '学习通'
				},
				{
					id: 'history-final',
					name: '期末考试',
					weight: 30,
					status: 'upcoming',
					score: null,
					estimate: { low: 85, likely: 90, high: 94 },
					dayOffset: 15,
					hour: 14,
					minute: 0,
					location: '文科楼 205'
				}
			],
			now
		),
		course(
			'course-english',
			'大学英语（四）',
			2,
			[
				{
					id: 'english-speaking',
					name: '口语展示',
					weight: 15,
					status: 'published',
					score: 88,
					estimate: estimateForScore(88)
				},
				{
					id: 'english-quiz',
					name: '平时测验',
					weight: 20,
					status: 'published',
					score: 91,
					estimate: estimateForScore(91)
				},
				{
					id: 'english-writing',
					name: '期末写作',
					weight: 25,
					status: 'upcoming',
					score: null,
					estimate: { low: 83, likely: 88, high: 92 },
					dayOffset: 7,
					hour: 17,
					minute: 0,
					location: '批改网'
				},
				{
					id: 'english-final',
					name: '期末考试',
					weight: 40,
					status: 'upcoming',
					score: null,
					estimate: { low: 86, likely: 90, high: 94 },
					dayOffset: 15,
					hour: 9,
					minute: 0,
					location: '外语楼 108'
				}
			],
			now
		)
	];
}
