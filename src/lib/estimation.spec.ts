import { describe, expect, it } from 'vitest';
import {
	calculateWeights,
	normalQuantile,
	predictCourse,
	sampleEstimate,
	suggestEstimateFromItems
} from './estimation';
import type { AssessmentItem, Course, Estimate } from './types';

const estimate = (low: number, likely: number, high: number): Estimate => ({ low, likely, high });

function item(overrides: Partial<AssessmentItem>): AssessmentItem {
	return {
		id: 'item',
		name: '分项',
		weight: 100,
		status: 'published',
		score: 80,
		estimate: estimate(72, 80, 86),
		dueAt: null,
		location: '',
		...overrides
	};
}

function course(items: AssessmentItem[], id = 'course-test'): Course {
	return { id, name: '测试课程', credits: 2, items };
}

describe('normalQuantile', () => {
	it('matches known standard-normal quantiles', () => {
		expect(normalQuantile(0.5)).toBeCloseTo(0, 10);
		expect(normalQuantile(0.15)).toBeCloseTo(-1.0364333895, 8);
		expect(normalQuantile(0.85)).toBeCloseTo(1.0364333895, 8);
		expect(normalQuantile(0.01)).toBeCloseTo(-2.326347874, 7);
		expect(normalQuantile(0.99)).toBeCloseTo(2.326347874, 7);
		expect(normalQuantile(0.25)).toBeCloseTo(-0.6744897502, 8);
	});

	it('is symmetric and approaches infinities at the edges', () => {
		expect(normalQuantile(0.2)).toBeCloseTo(-normalQuantile(0.8), 9);
		expect(normalQuantile(0)).toBe(-Infinity);
		expect(normalQuantile(1)).toBe(Infinity);
	});
});

describe('sampleEstimate', () => {
	it('returns a constant for a degenerate estimate', () => {
		expect(sampleEstimate(estimate(83, 83, 83), 0.001)).toBe(83);
		expect(sampleEstimate(estimate(83, 83, 83), 0.999)).toBe(83);
	});

	it('respects the P15 / P50 / P85 anchors and clips both tails', () => {
		const value = estimate(78, 86, 91);
		expect(sampleEstimate(value, 0.15)).toBeCloseTo(78, 6);
		expect(sampleEstimate(value, 0.5)).toBeCloseTo(86, 6);
		expect(sampleEstimate(value, 0.85)).toBeCloseTo(91, 6);

		for (const probability of [0, 0.0001, 0.01, 0.5, 0.99, 0.9999, 1]) {
			const sampled = sampleEstimate(value, probability);
			expect(Number.isFinite(sampled)).toBe(true);
			expect(sampled).toBeGreaterThanOrEqual(0);
			expect(sampled).toBeLessThanOrEqual(100);
		}
		expect(sampleEstimate(value, 0.01)).toBeLessThanOrEqual(78);
		expect(sampleEstimate(value, 0.99)).toBeGreaterThanOrEqual(91);
	});

	it('orders unsorted input defensively', () => {
		expect(sampleEstimate(estimate(91, 86, 78), 0.5)).toBeCloseTo(86, 6);
	});
});

describe('predictCourse', () => {
	it('returns a degenerate range for published scores only', () => {
		const result = predictCourse(
			course([item({ id: 'a', weight: 40, score: 80 }), item({ id: 'b', weight: 60, score: 90 })])
		);
		expect(result.stats).not.toBeNull();
		expect(result.stats?.p1).toBeCloseTo(86, 9);
		expect(result.stats?.p50).toBeCloseTo(86, 9);
		expect(result.stats?.p99).toBeCloseTo(86, 9);
		expect(result.stats?.mean).toBeCloseTo(86, 9);
		expect(result.weights.total).toBe(100);
	});

	it('normalizes the weights when they do not add up to 100', () => {
		const result = predictCourse(
			course([item({ id: 'a', weight: 20, score: 80 }), item({ id: 'b', weight: 30, score: 90 })])
		);
		expect(result.weights.total).toBe(50);
		expect(result.stats?.p50).toBeCloseTo(86, 9);
	});

	it('blends published scores with sampled ungraded estimates', () => {
		const result = predictCourse(
			course([
				item({ id: 'a', weight: 50, status: 'published', score: 80 }),
				item({
					id: 'b',
					weight: 50,
					status: 'upcoming',
					score: null,
					estimate: estimate(70, 80, 90)
				})
			])
		);
		const stats = result.stats;
		expect(stats).not.toBeNull();
		if (!stats) return;
		expect(stats.p1).toBeLessThanOrEqual(stats.p15);
		expect(stats.p15).toBeLessThanOrEqual(stats.p50);
		expect(stats.p50).toBeLessThanOrEqual(stats.p85);
		expect(stats.p85).toBeLessThanOrEqual(stats.p99);
		expect(stats.p50).toBeGreaterThan(75);
		expect(stats.p50).toBeLessThan(85);
		expect(result.histogram).toHaveLength(20);
		expect(result.histogram.reduce((sum, count) => sum + count, 0)).toBe(20_000);
	});

	it('is deterministic for the same course id and changes when weights change', () => {
		const first = predictCourse(
			course([
				item({ id: 'a', weight: 40, score: 80 }),
				item({
					id: 'b',
					weight: 60,
					status: 'pending',
					score: null,
					estimate: estimate(70, 80, 90)
				})
			])
		);
		const second = predictCourse(
			course([
				item({ id: 'a', weight: 40, score: 80 }),
				item({
					id: 'b',
					weight: 60,
					status: 'pending',
					score: null,
					estimate: estimate(70, 80, 90)
				})
			])
		);
		expect(first).toEqual(second);

		const changed = predictCourse(
			course([
				item({ id: 'a', weight: 80, score: 80 }),
				item({
					id: 'b',
					weight: 20,
					status: 'pending',
					score: null,
					estimate: estimate(70, 80, 90)
				})
			])
		);
		expect(changed.stats?.p85).not.toBeCloseTo(first.stats?.p85 ?? 0, 3);
	});

	it('returns no prediction when no positive weight exists', () => {
		const result = predictCourse(course([]));
		expect(result.stats).toBeNull();
		expect(result.histogram).toEqual([]);
		expect(result.weights.total).toBe(0);
	});
});

describe('calculateWeights', () => {
	it('splits weight by status and ignores non-positive weights', () => {
		const weights = calculateWeights([
			item({ status: 'published', weight: 20 }),
			item({ status: 'pending', weight: 20 }),
			item({ status: 'upcoming', weight: 60 }),
			item({ status: 'upcoming', weight: 0 })
		]);
		expect(weights).toEqual({ published: 20, pending: 20, upcoming: 60, total: 100 });
	});
});

describe('suggestEstimateFromItems', () => {
	it('uses the weighted average of published items', () => {
		const suggestion = suggestEstimateFromItems([
			item({ id: 'a', status: 'published', score: 80, weight: 20 }),
			item({ id: 'b', status: 'published', score: 90, weight: 30 }),
			item({ id: 'c', status: 'upcoming', score: null, weight: 50 })
		]);
		expect(suggestion.fromPublished).toBe(true);
		expect(suggestion.estimate).toEqual({ low: 78, likely: 86, high: 92 });
	});

	it('can exclude the item being converted from published to ungraded', () => {
		const suggestion = suggestEstimateFromItems(
			[
				item({ id: 'a', status: 'published', score: 80, weight: 20 }),
				item({ id: 'b', status: 'published', score: 90, weight: 30 })
			],
			'b'
		);
		expect(suggestion.estimate).toEqual({ low: 72, likely: 80, high: 86 });
	});

	it('falls back when there are no published scores', () => {
		expect(suggestEstimateFromItems([])).toEqual({
			estimate: { low: 72, likely: 82, high: 90 },
			fromPublished: false,
			publishedAverage: null
		});
	});
});
