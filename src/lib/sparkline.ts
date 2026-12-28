export interface SparklineShape {
	line: string;
	area: string;
	medianX: number;
	bandStart: number;
	bandEnd: number;
}

interface Point {
	x: number;
	y: number;
}

function round(value: number): number {
	return Math.round(value * 100) / 100;
}

function smoothLine(points: readonly Point[]): string {
	if (points.length === 0) return '';
	let path = `M${round(points[0].x)} ${round(points[0].y)}`;
	for (let index = 0; index < points.length - 1; index += 1) {
		const previous = points[index - 1] ?? points[index];
		const current = points[index];
		const next = points[index + 1];
		const following = points[index + 2] ?? next;
		const control1 = {
			x: current.x + (next.x - previous.x) / 6,
			y: current.y + (next.y - previous.y) / 6
		};
		const control2 = {
			x: next.x - (following.x - current.x) / 6,
			y: next.y - (following.y - current.y) / 6
		};
		path += ` C${round(control1.x)} ${round(control1.y)} ${round(control2.x)} ${round(control2.y)} ${round(next.x)} ${round(next.y)}`;
	}
	return path;
}

/**
 * Build a small SVG distribution silhouette from simulation histogram counts.
 * The curve lives in a 170 × 30 coordinate system and is stretched by CSS.
 */
export function buildSparkline(
	histogram: readonly number[],
	domainMin: number,
	domainMax: number,
	p15: number,
	p50: number,
	p85: number,
	width = 170,
	height = 30
): SparklineShape {
	const domainSpan = Math.max(domainMax - domainMin, 1e-9);
	const fraction = (value: number) => Math.min(1, Math.max(0, (value - domainMin) / domainSpan));
	const maxCount = Math.max(1, ...histogram);
	const topPadding = 4;
	const drawableHeight = height - 7;
	const points: Point[] = [{ x: 0, y: height }];

	histogram.forEach((count, index) => {
		const x = ((index + 0.5) / histogram.length) * width;
		const normalized = count / maxCount;
		const y = height - 1 - normalized * (drawableHeight - topPadding);
		points.push({ x, y });
	});
	points.push({ x: width, y: height });

	const line = smoothLine(points);
	const area = `${line} L${width} ${height} L0 ${height} Z`;

	return {
		line,
		area,
		medianX: round(fraction(p50) * width),
		bandStart: round(fraction(p15)),
		bandEnd: round(fraction(p85))
	};
}
