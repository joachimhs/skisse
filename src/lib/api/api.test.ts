// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { createHeadlessSkisse } from './headless.js';

describe('Headless SkisseController API', () => {
	it('applies atomic command batches and rolls back completely on error', () => {
		const ctrl = createHeadlessSkisse();
		const okRes = ctrl.apply([
			{ op: 'addShape', id: 'n1', type: 'rectangle', x: 0, y: 0, width: 120, height: 60, label: 'A' },
			{ op: 'addShape', id: 'n2', type: 'diamond', x: 240, y: 0, width: 100, height: 80, label: 'B' }
		]);
		expect(okRes.ok).toBe(true);
		expect(ctrl.getSnapshot().shapes).toHaveLength(2);

		// Batch with a valid addShape followed by an invalid diamond side -> must roll back BOTH
		const badRes = ctrl.apply([
			{ op: 'addShape', id: 'n3', type: 'circle', x: 400, y: 0, width: 80, height: 80 },
			{
				op: 'addArrow',
				id: 'bad-arrow',
				from: { id: 'n1', side: 'right' },
				to: { id: 'n2', side: 'left' } // invalid for diamond (must be vertex-3)
			}
		]);
		expect(badRes.ok).toBe(false);
		expect(badRes.errors[0].code).toBe('INVALID_SIDE');
		expect(badRes.errors[0].hint).toContain('vertex-0');
		// Rolled back: n3 must NOT exist
		expect(ctrl.getSnapshot().shapes).toHaveLength(2);
		expect(ctrl.getItem('n3')).toBeNull();
	});

	it('detects overlapping parallel arrows and resolves them when bent', () => {
		const ctrl = createHeadlessSkisse();
		const res1 = ctrl.apply([
			{ op: 'addShape', id: 'a', type: 'rectangle', x: 0, y: 0, width: 120, height: 60 },
			{ op: 'addShape', id: 'b', type: 'rectangle', x: 250, y: 0, width: 120, height: 60 },
			{ op: 'addArrow', id: 'e1', from: { id: 'a', side: 'right' }, to: { id: 'b', side: 'left' }, label: 'Req' },
			{ op: 'addArrow', id: 'e2', from: { id: 'b', side: 'left' }, to: { id: 'a', side: 'right' }, label: 'Res' }
		]);
		expect(res1.warnings.some((w) => w.code === 'OVERLAPPING_ARROWS')).toBe(true);

		const res2 = ctrl.apply([
			{ op: 'bendArrow', id: 'e1', bendOffset: { x: 0, y: -25 } },
			{ op: 'bendArrow', id: 'e2', bendOffset: { x: 0, y: 25 } }
		]);
		expect(res2.warnings.some((w) => w.code === 'OVERLAPPING_ARROWS')).toBe(false);
	});

	it('supports alignItems, distributeItems and autoLayout', () => {
		const ctrl = createHeadlessSkisse();
		ctrl.apply([
			{ op: 'addShape', id: 'a', type: 'rectangle', x: 10, y: 10, width: 100, height: 50 },
			{ op: 'addShape', id: 'b', type: 'rectangle', x: 10, y: 10, width: 100, height: 50 },
			{ op: 'addArrow', id: 'ab', from: { id: 'a', side: 'right' }, to: { id: 'b', side: 'left' } }
		]);
		expect(ctrl.getSnapshot().diagnostics.some((d) => d.code === 'OVERLAPPING_SHAPES')).toBe(true);

		const laidOut = ctrl.apply([{ op: 'autoLayout', direction: 'LR', rankGap: 100 }]);
		expect(laidOut.ok).toBe(true);
		const snap = laidOut.snapshot;
		const a = snap.shapes.find((s) => s.id === 'a')!;
		const b = snap.shapes.find((s) => s.id === 'b')!;
		expect(b.x).toBeGreaterThan(a.x + a.width);
		expect(snap.diagnostics.some((d) => d.code === 'OVERLAPPING_SHAPES')).toBe(false);
	});
});
