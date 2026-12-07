// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

export {
	createEmptyScene,
	getShapePolygonVertices,
	getSceneConnectionPoint,
	resolveArrowEndpoints,
	estimateTextBox,
	getSceneBounds
} from './svgTypes.js';
export type {
	Point2D,
	Rect2D,
	SceneShape,
	SceneArrow,
	SceneFreeText,
	SceneImage,
	SceneItem,
	ArrowEndpointRef,
	SkisseScene
} from './svgTypes.js';
export { sceneToSvg, paperLayerToScene, exportPaperLayerToSvg } from './svgSerializer.js';
export { parseSvgXml, svgToScene, sceneToPaperLayer } from './svgDeserializer.js';
