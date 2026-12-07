// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import { createHeadlessSkisse } from '../api/headless.js';

/** Reference Skisse SVG: Architecture diagram with bidirectional curved arrows and labels. */
export function getArchitectureExampleSvg(): string {
	const ctrl = createHeadlessSkisse();
	ctrl.apply([
		{
			op: 'addShape',
			id: 'client',
			type: 'rectangle',
			x: 40,
			y: 120,
			width: 150,
			height: 70,
			label: '<b>Klient</b><br>Nettleser / SPA',
			preset: 'blue'
		},
		{
			op: 'addShape',
			id: 'api',
			type: 'rectangle',
			x: 290,
			y: 120,
			width: 160,
			height: 70,
			label: '<b>API-tjeneste</b><br>REST / JSON',
			preset: 'purple'
		},
		{
			op: 'addShape',
			id: 'db',
			type: 'rectangle',
			x: 550,
			y: 120,
			width: 150,
			height: 70,
			label: '<b>Database</b><br>MySQL',
			preset: 'green'
		},
		{
			op: 'addArrow',
			id: 'a-req',
			from: { id: 'client', side: 'right' },
			to: { id: 'api', side: 'left' },
			bendOffset: { x: 0, y: -24 },
			endCap: 'arrow',
			label: 'HTTPS POST'
		},
		{
			op: 'addArrow',
			id: 'a-res',
			from: { id: 'api', side: 'left' },
			to: { id: 'client', side: 'right' },
			bendOffset: { x: 0, y: 24 },
			endCap: 'arrow',
			style: { dashStyle: 'dashed' },
			label: '200 OK'
		},
		{
			op: 'addArrow',
			id: 'a-sql',
			from: { id: 'api', side: 'right' },
			to: { id: 'db', side: 'left' },
			startCap: 'circle',
			endCap: 'arrow',
			label: 'SQL'
		},
		{
			op: 'groupItems',
			groupId: 'grp-backend',
			ids: ['api', 'db']
		}
	]);
	return ctrl.exportSvg();
}

/** Reference Skisse SVG: Flowchart with a decision diamond (vertex-N sides) and labeled branches. */
export function getFlowchartExampleSvg(): string {
	const ctrl = createHeadlessSkisse();
	ctrl.apply([
		{
			op: 'addShape',
			id: 'start',
			type: 'circle',
			x: 60,
			y: 120,
			width: 100,
			height: 60,
			label: '<b>Start</b>',
			preset: 'teal'
		},
		{
			op: 'addShape',
			id: 'check',
			type: 'diamond',
			x: 240,
			y: 100,
			width: 140,
			height: 100,
			label: 'Gyldig?',
			preset: 'yellow'
		},
		{
			op: 'addShape',
			id: 'ok',
			type: 'rectangle',
			x: 470,
			y: 50,
			width: 150,
			height: 64,
			label: 'Lagre data',
			preset: 'green'
		},
		{
			op: 'addShape',
			id: 'err',
			type: 'rectangle',
			x: 470,
			y: 185,
			width: 150,
			height: 64,
			label: 'Returner 400',
			preset: 'red'
		},
		{
			op: 'addArrow',
			id: 'a1',
			from: { id: 'start', side: 'right' },
			to: { id: 'check', side: 'vertex-3' },
			endCap: 'arrow'
		},
		{
			op: 'addArrow',
			id: 'a-yes',
			from: { id: 'check', side: 'vertex-0' },
			to: { id: 'ok', side: 'left' },
			bendOffset: { x: -10, y: -20 },
			endCap: 'arrow',
			label: 'Ja'
		},
		{
			op: 'addArrow',
			id: 'a-no',
			from: { id: 'check', side: 'vertex-2' },
			to: { id: 'err', side: 'left' },
			bendOffset: { x: -10, y: 20 },
			endCap: 'arrow',
			style: { dashStyle: 'dashed' },
			label: 'Nei'
		}
	]);
	return ctrl.exportSvg();
}
