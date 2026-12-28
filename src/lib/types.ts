export const STATUSES = ['published', 'pending', 'upcoming'] as const;

export type ComponentStatus = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<ComponentStatus, string> = {
	published: '已公布',
	pending: '未公布',
	upcoming: '未完成'
};

export interface Estimate {
	low: number;
	likely: number;
	high: number;
}

export interface AssessmentItem {
	id: string;
	name: string;
	weight: number;
	status: ComponentStatus;
	score: number | null;
	estimate: Estimate;
	dueAt: string | null;
	location: string;
}

export interface Course {
	id: string;
	name: string;
	credits: number;
	items: AssessmentItem[];
}

export interface CourseStats {
	p1: number;
	p15: number;
	p50: number;
	p85: number;
	p99: number;
	mean: number;
}

export interface WeightBreakdown {
	published: number;
	pending: number;
	upcoming: number;
	total: number;
}

export interface CoursePrediction {
	stats: CourseStats | null;
	histogram: number[];
	histogramMin: number;
	histogramMax: number;
	weights: WeightBreakdown;
}

export interface ExportEnvelope {
	app: 'coursepulse';
	version: 1;
	exportedAt: string;
	courses: Course[];
}
