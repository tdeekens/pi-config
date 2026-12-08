// Run: node --experimental-strip-types ~/.pi/agent/extensions/budget/test.ts
// Not loaded by Pi (only index.ts is an entry point).

import assert from "node:assert/strict";
import { test } from "node:test";
import {
	filledCells,
	levelFor,
	paceLevelFor,
	periodLevel,
	plainPainter,
	renderFooter,
	renderOverlay,
	shortEur,
	type Totals,
} from "./render.ts";

const totals: Totals = {
	periods: [
		{ key: "m", label: "Month", spent: 24.63, limit: 500, resetsAt: Date.UTC(2026, 11, 1) },
		{ key: "d", label: "Day", spent: 17.98, limit: 14.3, pace: true, resetsAt: Date.UTC(2026, 10, 24) },
		{ key: "w", label: "Week", spent: 24.35, limit: 100, pace: true, resetsAt: Date.UTC(2026, 10, 26) },
	],
	session: 3.6,
};

test("levelFor: budget windows, 70/90 thresholds, zero limit", () => {
	assert.equal(levelFor(34.9, 50), "normal");
	assert.equal(levelFor(35, 50), "warn");
	assert.equal(levelFor(45, 50), "error");
	assert.equal(levelFor(60, 50), "error");
	assert.equal(levelFor(0, 0), "normal");
	assert.equal(levelFor(1, 0), "error");
});

test("paceLevelFor: 125% warn, 200% error, zero pace", () => {
	assert.equal(paceLevelFor(12.4, 10), "normal");
	assert.equal(paceLevelFor(12.5, 10), "warn");
	assert.equal(paceLevelFor(19.9, 10), "warn");
	assert.equal(paceLevelFor(20, 10), "error");
	assert.equal(paceLevelFor(0, 0), "normal");
	assert.equal(paceLevelFor(1, 0), "error");
});

test("periodLevel: pace periods use pace thresholds, the monthly budget uses 70/90", () => {
	assert.equal(periodLevel({ key: "m", label: "", spent: 350, limit: 500, resetsAt: 0 }), "warn");
	assert.equal(periodLevel({ key: "d", label: "", spent: 350, limit: 100, pace: true, resetsAt: 0 }), "error");
	assert.equal(periodLevel({ key: "d", label: "", spent: 5, limit: 10, pace: true, resetsAt: 0 }), "normal");
});

test("filledCells: min one once spent, full at limit", () => {
	assert.equal(filledCells(0, 50, 3), 0);
	assert.equal(filledCells(0.01, 50, 3), 1);
	assert.equal(filledCells(17.98, 50, 3), 1);
	assert.equal(filledCells(30, 50, 3), 2);
	assert.equal(filledCells(50, 50, 3), 3);
	assert.equal(filledCells(80, 50, 3), 3);
	assert.equal(filledCells(17.98, 50, 10), 4);
});

test("shortEur", () => {
	assert.equal(shortEur(3.6), "3.6");
	assert.equal(shortEur(4), "4");
	assert.equal(shortEur(17.98), "18");
	assert.equal(shortEur(600), "600");
	assert.equal(shortEur(-1), "0");
});

test("footer: monthly headline in euros, day and week as percent of pace", () => {
	assert.equal(
		renderFooter(totals, plainPainter),
		"~€ m ▰▱▱▱▱▱▱▱▱▱ 25/500 │ d ▰▰▰ 126%  w ▰▱▱ 24% · s 3.60",
	);
});

test("overlay: rows, pace targets, percentages, resets", () => {
	const text = renderOverlay(totals, plainPainter).join("\n");
	assert.match(text, /Month .*€24\.63 \/ €500 +5% {2}resets Dec 1/);
	assert.match(text, /Day {5}▰{10} {2}€17\.98 \/ pace €14\.30 +126% {2}resets 00:00 UTC/);
	assert.match(text, /Week .*€24\.35 \/ pace €100\.00 +24% {2}resets Thu/);
	assert.match(text, /Session +€3\.60/);
});
