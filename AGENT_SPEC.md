# Skisse — Agent & SVG Specification (`@skaperiet/skisse`)

This document describes how AI agents should generate and manipulate diagrams so they render as crisp standalone SVGs **and** open with full interactive editing in Skisse (connected arrows, bend handles, editable rich-text labels, groups, and styling).

## 1. Shapes & Connection Points

| Shape `data-skisse-type` | SVG Primitive | Valid connection sides (`from-side` / `to-side`) |
|---|---|---|
| `rectangle` | `<rect rx="..." ry="...">` | `top`, `right`, `bottom`, `left` |
| `circle` | `<ellipse>` | `top`, `right`, `bottom`, `left` |
| `triangle` | `<polygon>` (3 points) | `vertex-0` (top), `vertex-1` (bottom-right), `vertex-2` (bottom-left), `edge-0`, `edge-1`, `edge-2` |
| `diamond` | `<polygon>` (4 points) | `vertex-0` (top), `vertex-1` (right), `vertex-2` (bottom), `vertex-3` (left), `edge-0..3` |

- **Shape labels**: `<text data-skisse-type="shape-text" data-skisse-parent="<shapeId>">` centered inside the shape. Supports `<b>`, `<i>`, `<u>` (via `<tspan font-weight="bold">`, etc.) and multi-line `<tspan>`.

## 2. Arrows, Bend Points & Arrow Labels

- Always connect arrows semantically using `data-skisse-from-id` + `data-skisse-from-side` and `data-skisse-to-id` + `data-skisse-to-side` so arrows stay attached when users drag shapes in Skisse.
- **Bend points**: `data-skisse-bend-x` and `data-skisse-bend-y` specify the midpoint offset in pixels, producing a smooth quadratic curve. For **bidirectional arrows** between two nodes, always use opposite offsets (e.g. `bend-y="-25"` and `bend-y="25"`).
- **End caps**: `data-skisse-start-cap` and `data-skisse-end-cap` accept `none`, `arrow`, `circle`, `cross`.
- **Dash styles**: `data-skisse-dash-style` accepts `solid`, `dashed`, `dotted`, `dash-dot`.
- **Arrow labels**: `<text data-skisse-type="arrow-text" data-skisse-parent="<arrowId>">` sits at the arrow midpoint/bend point inside a white pill-shaped badge `<rect data-skisse-type="arrow-text-bg" rx="14" ry="14" fill="#ffffff" stroke="<arrowStroke>" stroke-width="1.25">` so the label remains crisp and legible over the line.

## 3. Groups & Free Text

- **Groups**: flat `data-skisse-group="<groupId>"` attribute shared across members (never nested `<g>` groups).
- **Free text**: `<text data-skisse-type="text" data-skisse-id="...">` for headings, notes, and legends.

## 4. Programmatic Manipulation API (`@skaperiet/skisse/api`)

For incremental edits without regenerating raw SVG, use `createHeadlessSkisse(svg?)` (Node.js/CLI) or the live `<Skisse onReady={(controller) => ...} />` handle:

- `controller.getSnapshot()` — compact JSON summary + layout `diagnostics` (`OVERLAPPING_SHAPES`, `OVERLAPPING_ARROWS`, `TEXT_OVERFLOW`, `DETACHED_ARROW`).
- `controller.apply(commands, { dryRun })` — atomic command batch (`addShape`, `moveItems`, `resizeShape`, `setShapeText`, `addArrow`, `bendArrow`, `setArrowLabel`, `alignItems`, `distributeItems`, `autoLayout`, `groupItems`, etc.) with automatic rollback and actionable `errors[].hint`.
- `controller.exportSvg()` — exports a normalized, self-contained Skisse SVG.
- `validateSkisseSvg(svg)` and `normalizeSkisseSvg(svg)` from `@skaperiet/skisse/agent` validate and auto-compute arrow paths, arrowheads, and label backdrops.
