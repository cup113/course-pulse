import type { AssessmentItem } from './types';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const DAY_MS = 86_400_000;

export function formatCredits(value: number): string {
	if (!Number.isFinite(value)) return '0';
	return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function formatWeight(value: number): string {
	if (!Number.isFinite(value)) return '0';
	return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function formatScore(value: number): string {
	return Number.isFinite(value) ? value.toFixed(1) : '—';
}

export function formatRange(low: number, high: number): string {
	return `${low.toFixed(1)}–${high.toFixed(1)}`;
}

export function formatCompact(value: number): string {
	if (!Number.isFinite(value)) return '—';
	const rounded = Math.round(value * 10) / 10;
	return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function pad(value: number): string {
	return String(value).padStart(2, '0');
}

export function formatDateTime(iso: string, now = new Date()): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '时间待定';
	const datePart = `${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
	// Keep nearby term dates compact across the New Year; only distant dates show a year.
	const withinAYear = Math.abs(date.getTime() - now.getTime()) < 335 * DAY_MS;
	const yearPart = withinAYear ? '' : `${date.getFullYear()}.`;
	return `${yearPart}${datePart} ${WEEKDAYS[date.getDay()]} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toDateTimeLocalValue(iso: string | null): string {
	if (!iso) return '';
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '';
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface RelativeDeadline {
	label: string;
	urgent: boolean;
	overdue: boolean;
}

export function relativeDeadline(iso: string, now = new Date()): RelativeDeadline {
	const due = new Date(iso);
	if (Number.isNaN(due.getTime())) {
		return { label: '时间待定', urgent: false, overdue: false };
	}

	const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
	const startOfDueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
	const dayDifference = Math.round((startOfDueDay - startOfToday) / DAY_MS);
	const overdue = due.getTime() <= now.getTime();
	const urgent = !overdue && due.getTime() - now.getTime() <= 3 * DAY_MS;

	if (overdue) return { label: '已截止', urgent: false, overdue: true };
	if (dayDifference <= 0) return { label: '今天', urgent: true, overdue: false };
	if (dayDifference === 1) return { label: '明天', urgent: true, overdue: false };
	return { label: `${dayDifference} 天后`, urgent, overdue: false };
}

export interface EventDisplay {
	date: string | null;
	sub: string | null;
	subClass: 'soon' | 'overdue' | '';
	muted: boolean;
}

/**
 * Turn a component's optional time, deadline and location into the two lines
 * shown in the gradebook's last column.
 */
export function describeEvent(item: AssessmentItem, now = new Date()): EventDisplay {
	const location = item.location.trim();

	if (item.dueAt) {
		const date = formatDateTime(item.dueAt, now);
		if (item.status === 'upcoming') {
			const relative = relativeDeadline(item.dueAt, now);
			return {
				date,
				sub: [relative.label, location].filter(Boolean).join(' · '),
				subClass: relative.overdue ? 'overdue' : relative.urgent ? 'soon' : '',
				muted: false
			};
		}
		if (item.status === 'pending') {
			return {
				date,
				sub: ['成绩待公布', location].filter(Boolean).join(' · '),
				subClass: '',
				muted: false
			};
		}
		return { date, sub: location || null, subClass: '', muted: false };
	}

	if (item.status === 'pending') {
		return {
			date: null,
			sub: ['成绩待公布', location].filter(Boolean).join(' · '),
			subClass: '',
			muted: true
		};
	}
	if (item.status === 'upcoming') {
		return { date: null, sub: location || '未设时间', subClass: '', muted: true };
	}
	return { date: null, sub: location || '—', subClass: '', muted: true };
}
