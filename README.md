# @skaperiet/skisse

**Skisse** is an open-source, SVG-native diagram editor and viewer built with Svelte 5 and Paper.js. It is designed both for interactive diagramming and as a drop-in viewer/editor + programmatic manipulation API for AI-agent-generated SVG diagrams.

## Features

- **Backend-agnostic**: works standalone (local draft + SVG/PNG/JSON import/export) or plugged into any backend via `SkisseStoragePort`.
- **Round-trip SVG (`@skaperiet/skisse/svg`)**: exports crisp standalone SVGs with vector text, arrowheads, curved arrows, and readable white arrow-label backdrops while preserving `data-skisse-*` semantic metadata so reopening restores connected arrows, bend handles, editable labels, and groups.
- **Agent Manipulation API (`@skaperiet/skisse/api`)**: identical `SkisseController` contract for both headless Node.js pipelines (`createHeadlessSkisse`) and live `<Skisse onReady={...} />` instances with atomic transactions, layout helpers (`alignItems`, `distributeItems`, `autoLayout`), and layout diagnostics.
- **Agent Specification & Validator (`@skaperiet/skisse/agent`)**: `buildAgentPrompt()`, `SKISSE_TOOL_DEFINITIONS` (JSON Schema / MCP), `validateSkisseSvg()`, `normalizeSkisseSvg()`, and `AGENT_SPEC.md`.

## Quick Start

### View & Edit Agent-Generated SVG

```svelte
<script lang="ts">
  import { SkisseViewer } from '@skaperiet/skisse';
  import '@skaperiet/skisse/skisse-theme.css';

  let { svg } = $props();

  async function handleSave(updatedSvg: string) {
    svg = updatedSvg;
  }
</script>

<SkisseViewer {svg} editable={true} onSaveSvg={handleSave} />
```

### Programmatic Headless API (Node.js / Agent Pipeline)

```ts
import { createHeadlessSkisse } from '@skaperiet/skisse/api';
import { buildAgentPrompt, validateSkisseSvg } from '@skaperiet/skisse/agent';

const ctrl = createHeadlessSkisse();
ctrl.apply([
  { op: 'addShape', id: 'a', type: 'rectangle', x: 60, y: 100, width: 150, height: 64, label: '<b>Client</b>', preset: 'blue' },
  { op: 'addShape', id: 'b', type: 'rectangle', x: 320, y: 100, width: 150, height: 64, label: '<b>API</b>', preset: 'green' },
  { op: 'addArrow', id: 'e1', from: { id: 'a', side: 'right' }, to: { id: 'b', side: 'left' }, bendOffset: { x: 0, y: -20 }, label: 'HTTPS' }
]);

const svg = ctrl.exportSvg();
const check = validateSkisseSvg(svg);
```

## License

AGPL-3.0-only.
