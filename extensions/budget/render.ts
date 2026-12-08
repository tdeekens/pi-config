// Pure rendering for the budget footer and the /budget overlay.
// No Pi imports, so the test script can run it directly with Node.

export type Color = "success" | "warning" | "error" | "muted" | "dim" | "text" | "accent";

export interface Painter {
	fg(color: Color, text: string): string;
	bold(text: string): string;
}

export const plainPainter: Painter = { fg: (_c, t) => t, bold: (t) => t };

export interface Period {
	key: "d" | "w" | "m";
	label: string;
	spent: number;
	/** Monthly budget for "m"; the derived pace allowance for "d" and "w" (see `pace`). */
	limit: number;
	/** True when `limit` is a pace allowance: colour by overrun against it, not by share of a budget. */
	pace?: boolean;
	/** Next reset, epoch ms (UTC). */
	resetsAt: number;
}

export interface Totals {
	periods: Period[];
	session: number;
}

export type Level = "normal" | "warn" | "error";

/** Budget windows: yellow from 70% of the limit, red from 90%. Same thresholds as the context meter. */
export function levelFor(spent: number, limit: number): Level {
	if (limit <= 0) return spent > 0 ? "error" : "normal";
	const ratio = spent / limit;
	if (ratio >= 0.9) return "error";
	if (ratio >= 0.7) return "warn";
	return "normal";
}

/** Pace windows: yellow from 125% of pace, red from 200%. */
export const PACE_WARN = 1.25;
export const PACE_ERROR = 2;

export function paceLevelFor(spent: number, pace: number): Level {
	if (pace <= 0) return spent > 0 ? "error" : "normal";
	const ratio = spent / pace;
	if (ratio >= PACE_ERROR) return "error";
	if (ratio >= PACE_WARN) return "warn";
	return "normal";
}

export function periodLevel(period: Period): Level {
	return period.pace ? paceLevelFor(period.spent, period.limit) : levelFor(period.spent, period.limit);
}

const LEVEL_COLOR: Record<Level, Color> = { normal: "success", warn: "warning", error: "error" };

export function periodColor(period: Period): Color {
	return LEVEL_COLOR[periodLevel(period)];
}

/** Filled cells for a bar: at least one once anything is spent, all of them at or over the limit. */
export function filledCells(spent: number, limit: number, cells: number): number {
	if (spent <= 0) return 0;
	if (limit <= 0 || spent >= limit) return cells;
	return Math.min(cells, Math.max(1, Math.round((spent / limit) * cells)));
}

export function bar(period: Period, cells: number, p: Painter): string {
	const filled = filledCells(period.spent, period.limit, cells);
	return p.fg(periodColor(period), "▰".repeat(filled)) + p.fg("dim", "▱".repeat(cells - filled));
}

/** Compact euro amount: one decimal below €10, whole euros above. */
export function shortEur(value: number): string {
	const v = Math.max(0, value);
	if (v < 10) {
		const s = v.toFixed(1);
		return s.endsWith(".0") ? s.slice(0, -2) : s;
	}
	return String(Math.round(v));
}

export const HEADLINE_CELLS = 10;
export const GUARDRAIL_CELLS = 3;

/** Footer amount: euros against the monthly budget, percent of pace for day and week. */
function footerAmount(period: Period, color: Color, p: Painter): string {
	if (!period.pace) return p.fg(color, shortEur(period.spent)) + p.fg("muted", `/${shortEur(period.limit)}`);
	if (period.limit <= 0) return p.fg(color, period.spent > 0 ? "over" : "0%");
	return p.fg(color, percent(period.spent, period.limit));
}

function cell(period: Period, cells: number, p: Painter): string {
	const color = periodColor(period);
	return `${p.fg("muted", period.key)} ${bar(period, cells, p)} ${footerAmount(period, color, p)}`;
}

/**
 * Footer: monthly headline first, then the day and week pace bars after a divider.
 * Periods are ordered month, day, week (see computeTotals).
 * `~€ m ▰▱▱▱▱▱▱▱▱▱ 252/500 │ d ▰▰▱ 126%  w ▰▱▱ 24% · s 3.60`
 */
export function renderFooter(t: Totals, p: Painter): string {
	const [headline, ...paces] = t.periods;
	const head = cell(headline, HEADLINE_CELLS, p);
	const rails = paces.map((period) => cell(period, GUARDRAIL_CELLS, p)).join("  ");
	const session = `${p.fg("muted", "s")} ${p.fg("text", t.session.toFixed(2))}`;
	return `${p.fg("muted", "~€")} ${head} ${p.fg("dim", "│")} ${rails} ${p.fg("dim", "·")} ${session}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function describeReset(period: Period): string {
	const d = new Date(period.resetsAt);
	if (period.key === "d") return "resets 00:00 UTC";
	if (period.key === "w") return `resets ${DAYS[d.getUTCDay()]}`;
	return `resets ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function percent(spent: number, limit: number): string {
	if (limit <= 0) return "—";
	return `${Math.round((spent / limit) * 100)}%`;
}

export const OVERLAY_CELLS = 10;

/** Overlay body lines for /budget. */
export function renderOverlay(t: Totals, p: Painter): string[] {
	const lines: string[] = [];
	for (const period of t.periods) {
		const color = periodColor(period);
		const target = period.pace ? `pace €${period.limit.toFixed(2)}` : `€${period.limit}`;
		const money = `€${period.spent.toFixed(2)} / ${target}`.padEnd(24);
		lines.push(
			`${period.label.padEnd(8)}${bar(period, OVERLAY_CELLS, p)}  ${p.fg(color, money)}${p.fg(color, percent(period.spent, period.limit).padStart(4))}  ${p.fg("muted", describeReset(period))}`,
		);
	}
	lines.push(`${"Session".padEnd(8)}${" ".repeat(OVERLAY_CELLS)}  ${p.fg("text", `€${t.session.toFixed(2)}`)}`);
	return lines;
}
