// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import {
	buildAgentPrompt,
	getArchitectureExampleSvg,
	getFlowchartExampleSvg,
	normalizeSkisseSvg,
	SKISSE_TOOL_DEFINITIONS,
	validateSkisseSvg
} from './index.js';

describe('Agent specification & SVG validator', () => {
	it('produces valid reference examples', () => {
		const arch = validateSkisseSvg(getArchitectureExampleSvg());
		expect(arch.valid).toBe(true);
		expect(arch.errors).toHaveLength(0);

		const flow = validateSkisseSvg(getFlowchartExampleSvg());
		expect(flow.valid).toBe(true);
		expect(flow.errors).toHaveLength(0);
	});

	it('catches broken arrow references and normalizes minimal agent SVGs', () => {
		const broken = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" data-skisse-version="1">
			<g data-skisse-id="a1" data-skisse-type="arrow" data-skisse-from-id="missing" data-skisse-from-side="right"></g>
		</svg>`;
		const check = validateSkisseSvg(broken);
		expect(check.valid).toBe(false);
		expect(check.errors.some((e) => e.code === 'BROKEN_ARROW_FROM')).toBe(true);

		const minimal = `<svg xmlns="http://www.w3.org/2000/svg" data-skisse-version="1">
			<g data-skisse-id="n1" data-skisse-type="rectangle"><rect x="20" y="40" width="120" height="60" fill="#dbeafe" stroke="#2563eb" /></g>
			<g data-skisse-id="n2" data-skisse-type="rectangle"><rect x="260" y="40" width="120" height="60" fill="#dcfce7" stroke="#16a34a" /></g>
			<g data-skisse-id="a1" data-skisse-type="arrow" data-skisse-from-id="n1" data-skisse-from-side="right" data-skisse-to-id="n2" data-skisse-to-side="left" data-skisse-end-cap="arrow">
				<text data-skisse-type="arrow-text" data-skisse-parent="a1">Flow</text>
			</g>
		</svg>`;
		const normalized = normalizeSkisseSvg(minimal);
		expect(normalized).toContain('data-skisse-role="arrow-line"');
		expect(normalized).toContain('data-skisse-role="arrow-end-cap"');
		expect(normalized).toContain('data-skisse-type="arrow-text-bg"');
		expect(validateSkisseSvg(normalized).valid).toBe(true);
	});

	it('builds prompt and exports tool definitions', () => {
		const prompt = buildAgentPrompt({ language: 'no', includeExamples: true });
		expect(prompt).toContain('bendOffset');
		expect(prompt).toContain('arrow-text-bg');
		expect(prompt).toContain('vertex-0');
		expect(SKISSE_TOOL_DEFINITIONS.map((t) => t.name)).toContain('skisse_apply_commands');
	});
});
