// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { createHeadlessSkisse } from '../api/headless.js';
import { sceneToSvg, svgToScene } from './index.js';
import type { SceneArrow, SceneShape } from './svgTypes.js';

describe('SVG round-trip engine', () => {
	it('preserves shapes, connected arrows, bendOffsets, arrow labels, rich text and groups', () => {
		const ctrl = createHeadlessSkisse();
		const res = ctrl.apply([
			{
				op: 'addShape',
				id: 'api',
				type: 'rectangle',
				x: 40,
				y: 100,
				width: 180,
				height: 80,
				label: '<b>API Gateway</b><br><i>REST</i>',
				preset: 'blue',
				style: { cornerRadius: 8 }
			},
			{
				op: 'addShape',
				id: 'check',
				type: 'diamond',
				x: 340,
				y: 90,
				width: 140,
				height: 100,
				label: 'Gyldig?',
				preset: 'yellow'
			},
			{
				op: 'addArrow',
				id: 'a1',
				from: { id: 'api', side: 'right' },
				to: { id: 'check', side: 'vertex-3' },
				bendOffset: { x: 0, y: -25 },
				startCap: 'circle',
				endCap: 'arrow',
				style: { dashStyle: 'dashed' },
				label: 'HTTPS'
			},
			{
				op: 'groupItems',
				groupId: 'grp-1',
				ids: ['api', 'check']
			},
			{
				op: 'setBackground',
				mode: 'custom',
				customColor: '#f8fafc'
			}
		]);

		expect(res.ok).toBe(true);
		const svg = ctrl.exportSvg();
		expect(svg).toContain('data-skisse-version="1"');
		expect(svg).toContain('data-skisse-from-id="api"');
		expect(svg).toContain('data-skisse-to-side="vertex-3"');
		expect(svg).toContain('data-skisse-bend-y="-25"');
		expect(svg).toContain('data-skisse-type="arrow-text-bg"');
		expect(svg).toContain('data-skisse-type="arrow-text"');

		// Round-trip back into SkisseScene
		const parsed = svgToScene(svg);
		expect(parsed.background).toBe('custom');
		expect(parsed.backgroundCustomColor).toBe('#f8fafc');

		const apiShape = parsed.items.find((i): i is SceneShape => i.kind === 'shape' && i.id === 'api')!;
		expect(apiShape.type).toBe('rectangle');
		expect(apiShape.cornerRadius).toBe(8);
		expect(apiShape.groupId).toBe('grp-1');
		expect(apiShape.label?.html).toContain('<b>API Gateway</b>');
		expect(apiShape.label?.html).toContain('<i>REST</i>');

		const arrow = parsed.items.find((i): i is SceneArrow => i.kind === 'arrow' && i.id === 'a1')!;
		expect(arrow.fromRef).toEqual({ id: 'api', side: 'right' });
		expect(arrow.toRef).toEqual({ id: 'check', side: 'vertex-3' });
		expect(arrow.bendOffset).toEqual({ x: 0, y: -25 });
		expect(arrow.startCap).toBe('circle');
		expect(arrow.endCap).toBe('arrow');
		expect(arrow.dashStyle).toBe('dashed');
		expect(arrow.label?.html).toBe('HTTPS');

		// Re-serializing produces valid SVG again
		const svg2 = sceneToSvg(parsed);
		expect(svg2).toContain('data-skisse-id="a1"');
		expect(svg2).toContain('HTTPS');
	});

	it('heuristically imports plain SVGs without data-skisse-* attributes', () => {
		const plainSvg = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200">
				<rect id="box1" x="20" y="40" width="120" height="60" rx="4" fill="#dbeafe" stroke="#2563eb" />
				<text x="80" y="70" text-anchor="middle">Service A</text>
				<line x1="140" y1="70" x2="240" y2="70" stroke="#000" marker-end="url(#m)" />
				<circle id="c1" cx="290" cy="70" r="35" fill="#dcfce7" stroke="#16a34a" />
			</svg>
		`;
		const scene = svgToScene(plainSvg);
		const shapes = scene.items.filter((i): i is SceneShape => i.kind === 'shape');
		const arrows = scene.items.filter((i): i is SceneArrow => i.kind === 'arrow');

		expect(shapes).toHaveLength(2);
		expect(shapes[0].id).toBe('box1');
		expect(shapes[0].label?.html).toBe('Service A');
		expect(shapes[1].type).toBe('circle');
		expect(arrows).toHaveLength(1);
		expect(arrows[0].endCap).toBe('arrow');
	});

	it('faithfully imports plain SVGs with <style>, transforms, orthogonal paths, bidirectional markers, and nested containers', () => {
		const complexPlainSvg = `
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 420">
				<style>
					.outer { fill: #f5efe6; stroke: #b8a690; stroke-width: 2; }
					.pill { fill: #f1f5f9; }
					.title { font-size: 20px; font-weight: 700; fill: #1e293b; text-anchor: middle; }
					.sub { font-size: 13px; fill: #475569; text-anchor: middle; }
					.conn { fill: none; stroke: #2f5d50; stroke-width: 2.5; }
				</style>
				<g transform="translate(20, 20)">
					<rect id="mac" class="outer" x="0" y="0" width="240" height="340" rx="16" />
					<text class="title" x="120" y="34">Mac (vertsmaskin)</text>
					<text class="sub" x="120" y="60">git commit · push</text>
					<rect id="workdir" x="20" y="90" width="200" height="90" rx="10" fill="#ffffff" stroke="#b8a690" stroke-width="2" />
					<text class="title" x="120" y="120">Arbeidsmappe</text>
					<text class="sub" x="120" y="150">kildekode</text>
				</g>
				<rect id="rw-badge" class="pill" x="280" y="120" width="44" height="24" rx="6" />
				<text x="302" y="132" text-anchor="middle" dominant-baseline="central" font-weight="bold" fill="#2f5d50">RW</text>
				<line id="rw-arrow" class="conn" x1="240" y1="155" x2="350" y2="155" marker-start="url(#a)" marker-end="url(#a)" />
				<path id="ro-arrow" class="conn" d="M 240 280 H 290 V 210 H 350" marker-end="url(#a)" />
			</svg>
		`;
		const scene = svgToScene(complexPlainSvg);
		const shapes = scene.items.filter((i): i is SceneShape => i.kind === 'shape');
		const arrows = scene.items.filter((i): i is SceneArrow => i.kind === 'arrow');
		const texts = scene.items.filter((i) => i.kind === 'text');

		// Outer container keeps its translated coordinates and does NOT swallow its top title
		const mac = shapes.find((s) => s.id === 'mac')!;
		expect(mac.x).toBe(20);
		expect(mac.y).toBe(20);
		expect(mac.label).toBeUndefined();

		// Pill badge has NO stroke (strokeWidth === 0) and attaches its single centered 'RW' label
		const rwBadge = shapes.find((s) => s.id === 'rw-badge')!;
		expect(rwBadge.strokeWidth).toBe(0);
		expect(rwBadge.label?.html).toContain('<b>RW</b>');

		// Multi-text box preserves both texts at their own coordinates (no collision)
		const workdir = shapes.find((s) => s.id === 'workdir')!;
		expect(workdir.label).toBeUndefined();
		expect(texts.some((t) => t.html.includes('<b>Mac (vertsmaskin)</b>') && t.fontSize === 20)).toBe(true);
		expect(texts.some((t) => t.html.includes('<b>Arbeidsmappe</b>'))).toBe(true);

		// Bidirectional arrow gets both startCap and endCap + CSS stroke
		const rwArrow = arrows.find((a) => a.id === 'rw-arrow')!;
		expect(rwArrow.startCap).toBe('arrow');
		expect(rwArrow.endCap).toBe('arrow');
		expect(rwArrow.stroke).toBe('#2f5d50');

		// Orthogonal path M 240 280 H 290 V 210 H 350 ends at (350, 210), NOT (210, 350)!
		const roArrow = arrows.find((a) => a.id === 'ro-arrow')!;
		expect(roArrow.from).toEqual({ x: 240, y: 280 });
		expect(roArrow.to).toEqual({ x: 350, y: 210 });
		expect(roArrow.endCap).toBe('arrow');
	});
});
