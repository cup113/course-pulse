import type {
	AssessmentItem,
	Course,
	CoursePrediction,
	CourseStats,
	Estimate,
	WeightBreakdown
} from './types';

export const SIMULATION_RUNS = 20_000;
export const HISTOGRAM_BINS = 20;
export const ESTIMATE_QUANTILES = [0.15, 0.5, 0.85] as const;

export function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

export function roundToOne(value: number): number {
	return Math.round(value * 10) / 10;
}

function safeScore(value: number | null | undefined, fallback = 0): number {
	const numeric = Number(value);
	return Number.isFinite(numeric) ? clamp(numeric, 0, 100) : fallback;
}

/**
 * Inverse standard-normal CDF using Peter Acklam's rational approximation.
 * It is accurate to better than 1.15e-9 across the open interval (0, 1).
 */
export function normalQuantile(probability: number): number {
	if (probability <= 0) return -Infinity;
	if (probability >= 1) return Infinity;

	const a = [
		-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2,
		-3.066479806614716e1, 2.506628277459239
	];
	const b = [
		-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
		-1.328068155288572e1
	];
	const c = [
		-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734,
		4.374664141464968, 2.938163982698783
	];
	const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
	const lowerBreak = 0.02425;
	const upperBreak = 1 - lowerBreak;
	let q: number;
	let r: number;

	if (probability < lowerBreak) {
		q = Math.sqrt(-2 * Math.log(probability));
		return (
			(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
			((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
		);
	}

	if (probability <= upperBreak) {
		q = probability - 0.5;
		r = q * q;
		return (
			((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
			(((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
		);
	}

	q = Math.sqrt(-2 * Math.log(1 - probability));
	return -(
		(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
		((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
	);
}

function sampleFromSegment(
	values: readonly number[],
	segment: 0 | 1,
	probability: number,
	lower: number,
	upper: number
): number {
	const first = values[segment];
	const second = values[segment + 1];
	if (first === second) return clamp(first, lower, upper);

	const z1 = normalQuantile(ESTIMATE_QUANTILES[segment]);
	const z2 = normalQuantile(ESTIMATE_QUANTILES[segment + 1]);
	const sigma = (second - first) / (z2 - z1);
	const mu = first - sigma * z1;
	const safeProbability = clamp(probability, 1e-9, 1 - 1e-9);
	const value = mu + sigma * normalQuantile(safeProbability);
	return clamp(value, lower, upper);
}

/**
 * Draw one score from a P15 / P50 / P85 estimate.
 * Adjacent quantiles are joined with a truncated normal segment; the outer tails
 * reuse the nearest segment and are clipped to [0, P15] and [P85, 100].
 */
export function sampleEstimate(estimate: Estimate, probability: number): number {
	const values = [estimate.low, estimate.likely, estimate.high]
		.map((value) => safeScore(value))
		.sort((left, right) => left - right);

	if (values[0] === values[2]) return values[0];

	const p = clamp(probability, 0, 1);
	if (p < ESTIMATE_QUANTILES[0]) {
		return sampleFromSegment(values, 0, p, 0, values[0]);
	}
	if (p > ESTIMATE_QUANTILES[2]) {
		return sampleFromSegment(values, 1, p, values[2], 100);
	}
	if (p <= ESTIMATE_QUANTILES[1]) {
		return sampleFromSegment(values, 0, p, values[0], values[1]);
	}
	return sampleFromSegment(values, 1, p, values[1], values[2]);
}

function hashString(input: string): number {
	let hash = 2166136261;
	for (let index = 0; index < input.length; index += 1) {
		hash ^= input.charCodeAt(index);
		hash = Math.imul(hash, 16777619);
	}
	return hash >>> 0;
}

function mulberry32(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let value = state;
		value = Math.imul(value ^ (value >>> 15), value | 1);
		value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
}

function quantileOfSorted(sorted: readonly number[], quantile: number): number {
	const index = Math.min(sorted.length - 1, Math.floor(sorted.length * quantile));
	return sorted[index];
}

export function calculateWeights(items: readonly AssessmentItem[]): WeightBreakdown {
	const weights: WeightBreakdown = { published: 0, pending: 0, upcoming: 0, total: 0 };
	for (const item of items) {
		const weight = Number(item.weight);
		if (!Number.isFinite(weight) || weight <= 0) continue;
		weights[item.status] += weight;
		weights.total += weight;
	}
	return weights;
}

function histogramFor(
	sortedSamples: readonly number[],
	stats: CourseStats
): { histogram: number[]; histogramMin: number; histogramMax: number } {
	const span = stats.p99 - stats.p1;
	let low = clamp(stats.p1 - (span > 0 ? span * 0.08 : 1), 0, 100);
	let high = clamp(stats.p99 + (span > 0 ? span * 0.08 : 1), 0, 100);

	if (high - low < 1) {
		if (low <= 0) {
			low = 0;
			high = Math.min(100, low + 1);
		} else if (high >= 100) {
			high = 100;
			low = Math.max(0, high - 1);
		} else {
			low = Math.max(0, low - 0.5);
			high = Math.min(100, high + 0.5);
		}
	}
	if (high <= low) {
		low = 0;
		high = 1;
	}

	const histogram = new Array<number>(HISTOGRAM_BINS).fill(0);
	if (span < 1e-9) {
		histogram[Math.floor(HISTOGRAM_BINS / 2)] = sortedSamples.length;
		return { histogram, histogramMin: low, histogramMax: high };
	}

	for (const value of sortedSamples) {
		const rawIndex = Math.floor(((value - low) / (high - low)) * HISTOGRAM_BINS);
		const index = Math.min(HISTOGRAM_BINS - 1, Math.max(0, rawIndex));
		histogram[index] += 1;
	}
	return { histogram, histogramMin: low, histogramMax: high };
}

/**
 * Simulate one course. Each call uses the same seed derived from the course id,
 * so the displayed prediction is stable until the course data changes.
 */
export function predictCourse(course: Course, runs = SIMULATION_RUNS): CoursePrediction {
	const weights = calculateWeights(course.items);
	const weightedItems = course.items.filter((item) => {
		const weight = Number(item.weight);
		return Number.isFinite(weight) && weight > 0;
	});

	if (weightedItems.length === 0 || weights.total <= 0) {
		return {
			stats: null,
			histogram: [],
			histogramMin: 0,
			histogramMax: 100,
			weights
		};
	}

	const count = Math.max(1, Math.floor(runs));
	const random = mulberry32(hashString(course.id || 'course'));
	const samples = new Float64Array(count);

	for (let run = 0; run < count; run += 1) {
		let weightedSum = 0;
		for (const item of weightedItems) {
			const value =
				item.status === 'published'
					? safeScore(item.score)
					: sampleEstimate(item.estimate, random());
			weightedSum += value * Number(item.weight);
		}
		samples[run] = weightedSum / weights.total;
	}

	const sorted = Array.from(samples).sort((left, right) => left - right);
	const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
	const stats: CourseStats = {
		p1: quantileOfSorted(sorted, 0.01),
		p15: quantileOfSorted(sorted, 0.15),
		p50: quantileOfSorted(sorted, 0.5),
		p85: quantileOfSorted(sorted, 0.85),
		p99: quantileOfSorted(sorted, 0.99),
		mean
	};
	const { histogram, histogramMin, histogramMax } = histogramFor(sorted, stats);

	return { stats, histogram, histogramMin, histogramMax, weights };
}

export interface EstimateSuggestion {
	estimate: Estimate;
	fromPublished: boolean;
	publishedAverage: number | null;
}

/**
 * Suggest P15 / P50 / P85 for an ungraded item from the already-published
 * items in the same course. Without published scores it falls back to 72 / 82 / 90.
 */
export function suggestEstimateFromItems(
	items: readonly AssessmentItem[],
	excludeId?: string
): EstimateSuggestion {
	let publishedWeight = 0;
	let weightedScore = 0;

	for (const item of items) {
		if (item.id === excludeId || item.status !== 'published') continue;
		const weight = Number(item.weight);
		const score = Number(item.score);
		if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(score)) continue;
		publishedWeight += weight;
		weightedScore += score * weight;
	}

	if (publishedWeight <= 0) {
		return {
			estimate: { low: 72, likely: 82, high: 90 },
			fromPublished: false,
			publishedAverage: null
		};
	}

	const average = clamp(weightedScore / publishedWeight, 0, 100);
	const likely = roundToOne(average);
	const low = clamp(roundToOne(average - 8), 0, likely);
	const high = clamp(roundToOne(average + 6), likely, 100);
	return {
		estimate: { low, likely, high },
		fromPublished: true,
		publishedAverage: roundToOne(average)
	};
}
