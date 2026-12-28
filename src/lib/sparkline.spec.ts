import { describe, expect, it } from 'vitest';
import { buildSparkline } from './sparkline';

describe('buildSparkline', () => {
	it('builds a closed area path and bounded band positions', () => {
		const histogram = [1, 2, 4, 7, 10, 8, 5, 3, 1];
		const shape = buildSparkline(histogram, 80, 92, 84, 86, 88);
		expect(shape.line.startsWith('M')).toBe(true);
		expect(shape.area.endsWith('Z')).toBe(true);
		expect(shape.line).not.toMatch(/NaN|Infinity/);
		expect(shape.area).not.toMatch(/NaN|Infinity/);
		expect(shape.bandStart).toBeGreaterThanOrEqual(0);
		expect(shape.bandEnd).toBeLessThanOrEqual(1);
		expect(shape.bandStart).toBeLessThan(shape.bandEnd);
		expect(shape.medianX).toBeGreaterThan(0);
		expect(shape.medianX).toBeLessThan(170);
	});

	it('handles an all-zero histogram and values outside the domain', () => {
		const shape = buildSparkline([0, 0, 0, 0], 0, 1, 200, 86, -10);
		expect(shape.line).not.toMatch(/NaN|Infinity/);
		expect(shape.bandStart).toBe(1);
		expect(shape.bandEnd).toBe(0);
		expect(shape.medianX).toBe(170);
	});
});
