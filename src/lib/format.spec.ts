import { describe, expect, it } from 'vitest';
import {
	describeEvent,
	formatCompact,
	formatCredits,
	formatDateTime,
	formatScore,
	formatWeight,
	relativeDeadline,
	toDateTimeLocalValue
} from './format';
import type { AssessmentItem } from './types';

const now = new Date(2026, 11, 28, 12, 0, 0);

function item(overrides: Partial<AssessmentItem>): AssessmentItem {
	return {
		id: 'i',
		name: '分项',
		weight: 10,
		status: 'upcoming',
		score: null,
		estimate: { low: 72, likely: 82, high: 90 },
		dueAt: null,
		location: '',
		...overrides
	};
}

describe('number formatting', () => {
	it('formats credits, weights, scores and compact estimates', () => {
		expect(formatCredits(2)).toBe('2');
		expect(formatCredits(2.5)).toBe('2.5');
		expect(formatCredits(2.0)).toBe('2');
		expect(formatWeight(12.5)).toBe('12.5');
		expect(formatScore(84.5)).toBe('84.5');
		expect(formatCompact(86)).toBe('86');
		expect(formatCompact(86.25)).toBe('86.3');
	});
});

describe('date formatting and deadlines', () => {
	it('formats local dates with weekday and zero-padded time', () => {
		const due = new Date(2027, 0, 8, 9, 0).toISOString();
		expect(formatDateTime(due, now)).toBe('01.08 周五 09:00');
		expect(formatDateTime('bad', now)).toBe('时间待定');
	});

	it('round-trips an ISO instant to a datetime-local value', () => {
		const local = new Date(2027, 0, 8, 9, 0);
		expect(toDateTimeLocalValue(local.toISOString())).toBe('2027-01-08T09:00');
		expect(toDateTimeLocalValue(null)).toBe('');
	});

	it('describes relative deadlines and urgency', () => {
		const twoDays = new Date(2026, 11, 30, 23, 59).toISOString();
		expect(relativeDeadline(twoDays, now)).toEqual({
			label: '2 天后',
			urgent: true,
			overdue: false
		});

		const later = new Date(2027, 0, 8, 9, 0).toISOString();
		expect(relativeDeadline(later, now)).toEqual({
			label: '11 天后',
			urgent: false,
			overdue: false
		});

		const past = new Date(2026, 11, 27, 23, 59).toISOString();
		expect(relativeDeadline(past, now)).toMatchObject({ label: '已截止', overdue: true });
	});
});

describe('describeEvent', () => {
	it('shows the time, relative deadline and location for upcoming items', () => {
		const due = new Date(2026, 11, 30, 23, 59).toISOString();
		expect(
			describeEvent(item({ status: 'upcoming', dueAt: due, location: '线上提交' }), now)
		).toEqual({
			date: '12.30 周三 23:59',
			sub: '2 天后 · 线上提交',
			subClass: 'soon',
			muted: false
		});
	});

	it('shows pending grades and location without a date', () => {
		expect(describeEvent(item({ status: 'pending', location: '学习通' }), now)).toEqual({
			date: null,
			sub: '成绩待公布 · 学习通',
			subClass: '',
			muted: true
		});
	});

	it('uses dashes and fallbacks for empty optional fields', () => {
		expect(describeEvent(item({ status: 'published' }), now)).toMatchObject({
			date: null,
			sub: '—'
		});
		expect(describeEvent(item({ status: 'upcoming' }), now)).toMatchObject({
			date: null,
			sub: '未设时间'
		});
	});
});
