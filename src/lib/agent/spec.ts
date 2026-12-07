// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import { SKISSE_COLOR_PRESETS } from '../models.js';
import { SKISSE_API_CAPABILITIES } from '../api/headless.js';
import { getArchitectureExampleSvg, getFlowchartExampleSvg } from './examples.js';

export const SKISSE_CAPABILITIES = SKISSE_API_CAPABILITIES;

export interface AgentPromptOptions {
	language?: 'no' | 'en';
	includeExamples?: boolean;
	mode?: 'api' | 'svg' | 'both';
}

/**
 * Build a concise, authoritative prompt specification that teaches an AI agent
 * how to create and edit diagrams in Skisse (shapes, connected arrows, bend offsets,
 * arrow labels with white backdrops, rich text, groups, and color presets).
 */
export function buildAgentPrompt(options: AgentPromptOptions = {}): string {
	const lang = options.language ?? 'no';
	const includeExamples = options.includeExamples ?? false;
	const mode = options.mode ?? 'both';

	const presetsList = SKISSE_COLOR_PRESETS.map((p) => `${p.name} (${p.fill} / ${p.stroke})`).join(', ');

	const sections: string[] = [];

	if (lang === 'no') {
		sections.push(
			`# Skisse — Agent-spesifikasjon for diagrammer og SVG

Du produserer diagrammer som skal vises som SVG og senere kunne redigeres manuelt i **Skisse** (flytte figurer, bøye piler, endre etiketter, grupper og farger).

## 1. Figurer og koblingspunkter
- Støttede figurtyper: \`rectangle\` (med \`cornerRadius\`), \`circle\` (ellipse), \`triangle\`, \`diamond\`.
- **Koblingspunkter (sides)** som piler fester seg til:
  - \`rectangle\` og \`circle\`: \`top\`, \`right\`, \`bottom\`, \`left\`.
  - \`triangle\`: \`vertex-0\`, \`vertex-1\`, \`vertex-2\`, \`edge-0\`, \`edge-1\`, \`edge-2\` (0 = topp, med klokken).
  - \`diamond\`: \`vertex-0\` (topp), \`vertex-1\` (høyre), \`vertex-2\` (bunn), \`vertex-3\` (venstre), samt \`edge-0\`..\`edge-3\`.
- **Figur-etiketter (\`shape-text\`)**: sentreres inni figuren og følger figuren ved flytting. Støtter \`<b>\`, \`<i>\`, \`<u>\` og \`<br>\`. Gi figurene god margin rundt teksten (minst ~16px horisontal padding).

## 2. Piler, bøyningspunkt og pil-etiketter (VIKTIG)
- **Koble alltid piler til figur-ID og side** (\`from-id\`/\`from-side\` -> \`to-id\`/\`to-side\`). Da følger pilen automatisk med når brukeren flytter figurene i Skisse senere.
- **Bøyningspunkt (\`bendOffset\` / \`data-skisse-bend-x\`, \`data-skisse-bend-y\`)**: Offset fra midtpunktet mellom start og slutt. Gir en jevn kurve.
  - Ved **toveis piler** mellom samme to figurer MÅ du bruke motsatt \`bendOffset\` (f.eks. \`y: -25\` og \`y: 25\`) slik at pilene og etikettene ikke overlapper!
- **Endestykker (\`startCap\`, \`endCap\`)**: \`none\`, \`arrow\`, \`circle\`, \`cross\`.
- **Linjestiler (\`dashStyle\`)**: \`solid\`, \`dashed\`, \`dotted\`, \`dash-dot\`.
- **Pil-etiketter (\`arrow-text\`)**: Plasseres automatisk på pilens midtpunkt/bøyningspunkt med en **hvit bakgrunnsboks (\`arrow-text-bg\`)** slik at teksten alltid er lesbar over linjen. Etiketten følger pilen når den flyttes eller bøyes. Hold pil-etiketter korte (1–3 ord).

## 3. Grupper, fri tekst og fargepalett
- **Gruppering (\`groupId\` / \`data-skisse-group\`)**: Flat gruppe-ID (ikke nøstede grupper) for logiske klynger som brukeren kan flytte samlet uten å bryte pilkoblinger.
- **Fri tekst (\`text\`)**: For overskrifter, notater og tegnforklaringer.
- **Fargepreseter**: ${presetsList}.`
		);
	} else {
		sections.push(
			`# Skisse — Agent Specification for Diagrams & SVG

You produce diagrams that render as standalone SVG and can later be edited manually in **Skisse** (moving shapes, bending arrows, editing labels, groups, and colors).

## 1. Shapes & Connection Points
- Supported shape types: \`rectangle\` (with \`cornerRadius\`), \`circle\` (ellipse), \`triangle\`, \`diamond\`.
- **Connection sides** that arrows snap to:
  - \`rectangle\` & \`circle\`: \`top\`, \`right\`, \`bottom\`, \`left\`.
  - \`triangle\`: \`vertex-0..2\`, \`edge-0..2\` (0 = top, clockwise).
  - \`diamond\`: \`vertex-0\` (top), \`vertex-1\` (right), \`vertex-2\` (bottom), \`vertex-3\` (left), plus \`edge-0..3\`.
- **Shape labels (\`shape-text\`)**: centered inside the shape, moves with it, supports \`<b>\`, \`<i>\`, \`<u>\`, \`<br>\`. Size shapes with at least ~16px horizontal padding around text.

## 2. Arrows, Bend Points & Arrow Labels (CRITICAL)
- **Always connect arrows by shape ID + side** (\`from-id\`/\`from-side\` -> \`to-id\`/\`to-side\`) so arrows follow when the user moves shapes later.
- **Bend offset (\`bendOffset\` / \`data-skisse-bend-x\`, \`data-skisse-bend-y\`)**: offset from the midpoint between start and end for smooth curves.
  - For **bidirectional arrows** between the same two shapes, ALWAYS set opposite bend offsets (e.g. \`y: -25\` and \`y: 25\`) so arrows and labels never overlap!
- **Caps (\`startCap\`, \`endCap\`)**: \`none\`, \`arrow\`, \`circle\`, \`cross\`.
- **Dash styles (\`dashStyle\`)**: \`solid\`, \`dashed\`, \`dotted\`, \`dash-dot\`.
- **Arrow labels (\`arrow-text\`)**: automatically placed at the arrow midpoint/bend point with a **white backdrop (\`arrow-text-bg\`)** for readability, and move dynamically with the arrow. Keep arrow labels concise (1–3 words).

## 3. Groups, Free Text & Color Presets
- **Groups (\`groupId\` / \`data-skisse-group\`)**: flat group tag (non-nested) for logical clusters without breaking arrow connections.
- **Free text (\`text\`)**: titles, annotations, legends.
- **Color presets**: ${presetsList}.`
		);
	}

	if (mode === 'api' || mode === 'both') {
		sections.push(
			lang === 'no'
				? `## 4. Manipulasjons-API (anbefalt ved oppretting og redigering)
Bruk \`skisse_inspect\` for å lese eksisterende diagram og \`skisse_apply_commands\` for atomiske endringer (opprette former med egne ID-er, koble piler med \`bendOffset\` og \`label\`, justere med \`alignItems\`/\`distributeItems\`/\`autoLayout\`). Alle kommandoer i en batch rulles tilbake hvis én feiler.`
				: `## 4. Manipulation API (recommended for creating & editing)
Call \`skisse_inspect\` to read the current diagram and \`skisse_apply_commands\` for atomic batches (add shapes with deterministic IDs, connect arrows with \`bendOffset\` and \`label\`, arrange with \`alignItems\`/\`distributeItems\`/\`autoLayout\`). Batches roll back atomically on error.`
		);
	}

	if (mode === 'svg' || mode === 'both') {
		sections.push(
			lang === 'no'
				? `## 5. Skisse SVG-attributter (ved direkte SVG-generering)
- Rot: \`<svg data-skisse-version="1" data-skisse-bg="white|transparent|custom" data-skisse-bg-color="#ffffff" viewBox="...">\`
- Figur: \`<g data-skisse-id="n1" data-skisse-type="rectangle|circle|triangle|diamond" data-skisse-corner-radius="6" data-skisse-dash-style="solid" data-skisse-group="grp1">\` med \`<rect>/<ellipse>/<polygon>\` og valgfri \`<text data-skisse-type="shape-text" data-skisse-parent="n1">\`.
- Pil: \`<g data-skisse-id="a1" data-skisse-type="arrow" data-skisse-from-id="n1" data-skisse-from-side="right" data-skisse-to-id="n2" data-skisse-to-side="left" data-skisse-start-cap="none" data-skisse-end-cap="arrow" data-skisse-bend-x="0" data-skisse-bend-y="-25" data-skisse-dash-style="solid">\` med \`<path data-skisse-role="arrow-line">\`, pilspiss og valgfri \`<rect data-skisse-type="arrow-text-bg">\` + \`<text data-skisse-type="arrow-text" data-skisse-parent="a1">\`.`
				: `## 5. Skisse SVG Attributes (when emitting raw SVG)
- Root: \`<svg data-skisse-version="1" data-skisse-bg="white|transparent|custom" data-skisse-bg-color="#ffffff" viewBox="...">\`
- Shape: \`<g data-skisse-id="n1" data-skisse-type="rectangle|circle|triangle|diamond" data-skisse-corner-radius="6" data-skisse-dash-style="solid" data-skisse-group="grp1">\` containing \`<rect>/<ellipse>/<polygon>\` and optional \`<text data-skisse-type="shape-text" data-skisse-parent="n1">\`.
- Arrow: \`<g data-skisse-id="a1" data-skisse-type="arrow" data-skisse-from-id="n1" data-skisse-from-side="right" data-skisse-to-id="n2" data-skisse-to-side="left" data-skisse-start-cap="none" data-skisse-end-cap="arrow" data-skisse-bend-x="0" data-skisse-bend-y="-25" data-skisse-dash-style="solid">\` with \`<path data-skisse-role="arrow-line">\`, caps, and optional \`<rect data-skisse-type="arrow-text-bg">\` + \`<text data-skisse-type="arrow-text" data-skisse-parent="a1">\`.`
		);
	}

	if (includeExamples) {
		sections.push(
			`## Eksempel 1 — Systemarkitektur (toveis bøyde piler + etiketter)\n\`\`\`xml\n${getArchitectureExampleSvg()}\n\`\`\``
		);
		sections.push(
			`## Eksempel 2 — Flytdiagram (diamant med vertex-koblinger)\n\`\`\`xml\n${getFlowchartExampleSvg()}\n\`\`\``
		);
	}

	return sections.join('\n\n');
}
