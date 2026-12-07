<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import type paper from 'paper';
    import { generateId as generateUuidIsh } from '../util/uuid.js';
    import type { BackgroundMode, SkisseFolder, SkisseMeta, SkisseVisibility } from '../models.js';
    import type { SkisseEmbedHelper, SkisseSession, SkisseStoragePort } from '../config.js';
    import SkisseToolbar from './SkisseToolbar.svelte';
    import SkissePropertyPanel from './SkissePropertyPanel.svelte';
    import SkisseFileNavigator from './SkisseFileNavigator.svelte';
    import SkisseSaveDialog from './SkisseSaveDialog.svelte';
    import SkisseShortcutsModal from './SkisseShortcutsModal.svelte';
    import Icon from './icons/Icon.svelte';
    import { createPreview as createShapePreview, createFinalShape as createFinalShapeFromModule } from '../engine/shapeCreation.js';
    import {
        exportJson,
        importJson,
        importImage,
        serializeDrawingToJson,
        generatePngBlob as generatePngBlobModule,
        downloadBlob
    } from '../engine/exportImport.js';
    import {
        getConnectionPoints as getConnectionPointsUtil,
        findNearestConnectionPoint as findNearestConnectionPointUtil,
        createArrow as createArrowUtil,
        rebuildArrowCaps as rebuildArrowCapsUtil,
        updateArrowGeometry as updateArrowGeometryUtil,
        refreshArrowConnections,
        createSnapManager
    } from '../engine/arrowUtils.js';
    import {
        isAttachment,
        getSelectionBounds,
        expandWithAttachments,
        removeWithAttachments,
        collectItemsInRect,
        assignFreshIds,
        renderSelectionHandles,
        expandWithGroupMembers,
        getGroupState,
        setGroupId,
    } from '../engine/selection.js';
    import {
        renderRichTextToRaster as renderRichTextToRasterModule,
        createTextEditWrapper as createTextEditWrapperModule,
        createTextOverlay as createTextOverlayModule,
        editFreeText as editFreeTextModule,
        editTextInShape as editTextInShapeModule,
        moveTextWithShape as moveTextWithShapeModule,
        editTextOnArrow as editTextOnArrowModule,
        moveTextWithArrow as moveTextWithArrowModule,
        type TextEditingContext,
    } from '../engine/textEditing.js';
    import {
        computeSnapAndGuides, drawGuides, clearGuides,
    } from '../engine/smartGuides.js';
    import {
        paperLayerToScene,
        exportPaperLayerToSvg,
        svgToScene,
        sceneToPaperLayer,
        sceneToSvg
    } from '../svg/index.js';
    import {
        applyCommandsToScene,
        buildSnapshot,
        SKISSE_API_CAPABILITIES,
        type SkisseApiEvent,
        type SkisseCommand,
        type SkisseController,
        type SkisseItemSummary
    } from '../api/index.js';

    let {
        storage = undefined as SkisseStoragePort | undefined,
        session = { user: null, authenticated: false, isAdmin: false } as SkisseSession,
        initialSkisseId = '',
        requestedId = null as string | null,
        initialSvg = null as string | null,
        initialJson = null as string | null,
        onSaveSvg = undefined as ((svg: string, meta?: { pngBlob?: Blob | null }) => void | Promise<void>) | undefined,
        onChange = undefined as ((dirty: boolean) => void) | undefined,
        onReady = undefined as ((controller: SkisseController) => void) | undefined,
        onSkisseIdChange = undefined as ((id: string) => void) | undefined,
        showFileNavigator: showFileNavigatorProp = undefined as boolean | undefined,
        showToolbarFileActions = true,
        embedHelper = undefined as SkisseEmbedHelper | undefined,
        height = 'calc(100vh - 110px)',
    }: {
        storage?: SkisseStoragePort;
        session?: SkisseSession;
        initialSkisseId?: string;
        requestedId?: string | null;
        initialSvg?: string | null;
        initialJson?: string | null;
        onSaveSvg?: (svg: string, meta?: { pngBlob?: Blob | null }) => void | Promise<void>;
        onChange?: (dirty: boolean) => void;
        onReady?: (controller: SkisseController) => void;
        onSkisseIdChange?: (id: string) => void;
        showFileNavigator?: boolean;
        showToolbarFileActions?: boolean;
        embedHelper?: SkisseEmbedHelper;
        height?: string;
    } = $props();

    let skisseId: string = '';

    // Nudge step
    let nudgeStep = $state(1);
    const nudgeOptions = [0.1, 0.5, 1, 5, 10];

    // Persistence state
    let currentSkisse: SkisseMeta | null = $state(null);
    let isDirty = $state(false);
    let isSaving = $state(false);
    let showSaveDialog = $state(false);
    let pendingAfterSave: (() => void) | null = null;
    let showFileNavigator = $state(true);
    let skisseFolders: SkisseFolder[] = $state([]);
    let allSkisser: SkisseMeta[] = $state([]);
    let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
    let forceSaveInterval: ReturnType<typeof setInterval> | null = null;
    const apiListeners = new Set<(event: SkisseApiEvent) => void>();

    let isAuthenticated = $derived(!!session?.authenticated);
    let isAdmin = $derived(!!session?.authenticated && !!session?.isAdmin);
    let fileNavigatorEnabled = $derived(showFileNavigatorProp ?? !!storage);

    $effect(() => {
        onChange?.(isDirty);
    });

    let canvasEl: HTMLCanvasElement;
    let paperScope: paper.PaperScope;
    let activeTool = $state('pointer');
    let toolLocked = $state(false);

    // Document settings
    // A new sketch starts on a white sheet. Saved sketches carry their own
    // background in the file and keep it when they are loaded.
    const DEFAULT_EXPORT_BG = 'white';
    const DEFAULT_EXPORT_BG_CUSTOM_COLOR = '#f0f4f8';

    let exportBg = $state(DEFAULT_EXPORT_BG);
    let exportBgCustomColor = $state(DEFAULT_EXPORT_BG_CUSTOM_COLOR);
    let isFullscreen = $state(false);
    let zoomLevel = $state(1);
    let showShortcutsModal = $state(false);

    function zoomIn() {
        if (!paperScope) return;
        zoomLevel = Math.min(zoomLevel * 1.25, 5);
        paperScope.view.zoom = zoomLevel;
        showSelectionHandles();
    }

    function zoomOut() {
        if (!paperScope) return;
        zoomLevel = Math.max(zoomLevel / 1.25, 0.2);
        paperScope.view.zoom = zoomLevel;
        showSelectionHandles();
    }

    function zoomReset() {
        if (!paperScope) return;
        zoomLevel = 1;
        paperScope.view.zoom = 1;
        showSelectionHandles();
    }

    function zoomToFit() {
        if (!paperScope) return;
        const drawingLayer = paperScope.project.layers.find(l => l.name === 'drawing');
        if (!drawingLayer || drawingLayer.children.length === 0) return;

        const padding = 40;
        const bounds = drawingLayer.bounds;
        const viewSize = paperScope.view.viewSize;
        const scaleX = (viewSize.width - padding * 2) / bounds.width;
        const scaleY = (viewSize.height - padding * 2) / bounds.height;
        zoomLevel = Math.min(scaleX, scaleY, 5);
        paperScope.view.zoom = zoomLevel;
        paperScope.view.center = bounds.center;
        showSelectionHandles();
    }

    function toggleFullscreen() {
        isFullscreen = !isFullscreen;
        // Let the DOM update, then tell Paper.js about the new size
        requestAnimationFrame(() => {
            if (!paperScope || !canvasEl) return;
            const rect = canvasEl.parentElement!.getBoundingClientRect();
            paperScope.view.viewSize = new paperScope.Size(rect.width, rect.height);
        });
    }

    function revertToolIfNotLocked() {
        if (!toolLocked) {
            activeTool = 'pointer';
        }
    }

    // Default styles per tool type — remembered across drawings
    const toolDefaults: Record<string, any> = {
        rectangle: { fill: '#ffffff', stroke: '#000000', strokeWidth: 2, opacity: 100, cornerRadius: 0, dashStyle: 'solid', noFill: false },
        circle:    { fill: '#ffffff', stroke: '#000000', strokeWidth: 2, opacity: 100, dashStyle: 'solid', noFill: false },
        triangle:  { fill: '#ffffff', stroke: '#000000', strokeWidth: 2, opacity: 100, dashStyle: 'solid', noFill: false },
        diamond:   { fill: '#ffffff', stroke: '#000000', strokeWidth: 2, opacity: 100, dashStyle: 'solid', noFill: false },
        arrow:     { fill: '#ffffff', stroke: '#000000', strokeWidth: 2, opacity: 100, startCap: 'none', endCap: 'arrow', dashStyle: 'solid' },
        text:      { fill: '#000000', stroke: '#000000', strokeWidth: 2, opacity: 100, fontFamily: 'Poppins, sans-serif' },
    };

    function saveToolDefaults(type: string) {
        if (!toolDefaults[type]) toolDefaults[type] = { fill: '#ffffff', stroke: '#000000', strokeWidth: 2, opacity: 100 };
        const d = toolDefaults[type];
        d.fill = panelFillColor;
        d.stroke = panelStrokeColor;
        d.strokeWidth = panelStrokeWidth;
        d.opacity = panelOpacity;
        if (type !== 'text' && type !== 'shape-text') {
            d.dashStyle = panelDashStyle;
            if (type !== 'arrow') d.noFill = panelNoFill;
        }
        if (type === 'rectangle') d.cornerRadius = panelCornerRadius;
        if (type === 'arrow') { d.startCap = panelStartCap; d.endCap = panelEndCap; }
        if (type === 'text' || type === 'shape-text') d.fontFamily = panelFontFamily;
    }

    function getToolDefaults(type: string) {
        return toolDefaults[type] || { fill: '#ffffff', stroke: '#000000', strokeWidth: 2, opacity: 100 };
    }

    // Property panel state
    let panelFillColor = $state('#ffffff');
    let panelStrokeColor = $state('#000000');
    let panelStrokeWidth = $state(2);
    let panelStartCap = $state('none');
    let panelEndCap = $state('arrow');
    let panelCornerRadius = $state(0);
    let panelOpacity = $state(100);
    let panelFontFamily = $state('Poppins, sans-serif');
    let panelDashStyle = $state('solid');
    let panelNoFill = $state(false);

    function dashStyleToArray(style: string): number[] {
        switch (style) {
            case 'dashed': return [10, 5];
            case 'dotted': return [2, 4];
            case 'dash-dot': return [10, 4, 2, 4];
            default: return [];
        }
    }

    // Pointer-tool selection state. `selectedItems` is the source of truth;
    // `selectedItem` is the single-selection shortcut used by everything that
    // only makes sense for one item (resize handles, text editing, ...).
    let selectedItems: paper.Item[] = $state([]);
    let selectedItem: paper.Item | null = $derived(selectedItems.length === 1 ? selectedItems[0] : null);
    let selectionCount = $derived(selectedItems.length);
    let hasSelection = $derived(selectedItems.length > 0);

    // Grouping (Akse's model: a shared `groupId` tag, not nested items).
    // `groupId` lives in `item.data`, which Svelte doesn't track, so this is
    // recomputed explicitly whenever the selection or the grouping changes.
    let groupState = $state({ canGroup: false, canUngroup: false, isWholeGroup: false });
    let showGroupOverlay = $derived(groupState.canGroup || groupState.canUngroup);
    let groupOverlayPos = $state({ x: 0, y: 0 });

    let handles: paper.Item[] = [];
    let handlesLayer: paper.Layer | null = null;
    let dragOffset: paper.Point | null = null;
    let activeHandle: paper.Item | null = null;
    let isPanning = false;

    // Rubber-band selection (the "merk flere" tool)
    let selectionRectStart: paper.Point | null = null;
    let selectionRectPreview: paper.Item | null = null;

    function getDrawingLayer(): paper.Layer | undefined {
        return paperScope?.project.layers.find(l => l.name === 'drawing');
    }

    function clearSelection() {
        if (handlesLayer) handlesLayer.removeChildren();
        handles = [];
        selectedItems = [];
        activeHandle = null;
        groupState = getGroupState(selectedItems);
    }

    function showSelectionHandles() {
        if (!paperScope || !handlesLayer) return;
        handles = renderSelectionHandles(paperScope, handlesLayer, selectedItems);
        groupState = getGroupState(selectedItems);
        updateGroupOverlayPosition();
    }

    /**
     * Place the Grupper/Avgrupper button above the selection, lined up with its
     * top-left corner — the same placement Vektor uses for its overlay.
     */
    function updateGroupOverlayPosition() {
        if (!paperScope || !canvasEl || selectedItems.length === 0) return;
        const bounds = getSelectionBounds(selectedItems);
        if (!bounds) return;

        const topLeft = paperScope.view.projectToView(bounds.topLeft);
        // Keep the button on the canvas when the selection runs off an edge
        const buttonWidth = 110;
        groupOverlayPos = {
            x: Math.min(Math.max(topLeft.x, 4), Math.max(4, canvasEl.clientWidth - buttonWidth)),
            y: Math.max(topLeft.y - 32, 4),
        };
    }

    function selectSingle(item: paper.Item) {
        setSelection([item]);
    }

    function setSelection(items: paper.Item[]) {
        // Touching one member of a group selects the whole group
        selectedItems = expandWithGroupMembers(getDrawingLayer(), items);
        syncPanelFromSelection();
        showSelectionHandles();
    }

    /** Shift-click: add the item, or drop it when it is already selected. */
    function toggleInSelection(item: paper.Item) {
        const dl = getDrawingLayer();
        const affected = expandWithGroupMembers(dl, [item]);
        const next = selectedItems.includes(item)
            ? selectedItems.filter(i => !affected.includes(i))
            : [...selectedItems, ...affected.filter(i => !selectedItems.includes(i))];

        selectedItems = next;
        syncPanelFromSelection();
        showSelectionHandles();
    }

    // --- Grouping ---

    function handleGroup() {
        if (!groupState.canGroup) return;
        setGroupId(selectedItems, generateUuidIsh());
        showSelectionHandles();
        saveState();
    }

    function handleUngroup() {
        if (!groupState.canUngroup) return;
        setGroupId(selectedItems, null);
        showSelectionHandles();
        saveState();
    }

    /**
     * Re-attach arrows after items have moved, and bring arrow labels along.
     * `movedIds` limits the work to the arrows the move can have affected.
     */
    function syncArrowsAfterMove(movedIds: Set<string>) {
        const dl = getDrawingLayer();
        if (!dl || !paperScope) return;

        refreshArrowConnections(paperScope, movedIds);
        for (const child of dl.children) {
            if (child.data?.type === 'arrow' && child.data.textItemId) {
                moveTextWithArrowModule(getDrawingLayer, child);
            }
        }
    }

    /**
     * Move the whole selection by `delta`: shapes take their text with them,
     * selected arrows move as a unit, and every arrow connected to something
     * that moved is re-drawn between its connection points.
     */
    function moveSelectionBy(delta: paper.Point) {
        if (!paperScope || selectedItems.length === 0) return;

        const movedIds = new Set<string>();
        for (const item of selectedItems) {
            item.position = item.position.add(delta);
            if (item.data?.id) movedIds.add(item.data.id);
            if (item.data?.type !== 'arrow') {
                moveTextWithShapeModule(getDrawingLayer, item);
            }
        }
        syncArrowsAfterMove(movedIds);
    }

    /** Drag the selection, snapping it to the other items on the way. */
    function dragSelectionBy(rawDelta: paper.Point) {
        if (!paperScope) return;

        let delta = rawDelta;
        let snapGuides: { from: { x: number; y: number }; to: { x: number; y: number } }[] = [];

        const dl = getDrawingLayer();
        const selBounds = getSelectionBounds(selectedItems);
        if (dl && selBounds) {
            const tentative = new paperScope.Rectangle(
                selBounds.x + delta.x, selBounds.y + delta.y,
                selBounds.width, selBounds.height
            );
            const others = dl.children.filter(
                c => !selectedItems.includes(c) && c.data?.type !== 'arrow' && !isAttachment(c)
            );
            const snap = computeSnapAndGuides(tentative, others);
            delta = delta.add(new paperScope.Point(snap.snapDelta.x, snap.snapDelta.y));
            snapGuides = snap.guides;
        }

        moveSelectionBy(delta);
        showSelectionHandles();
        // Draw guides AFTER the handles, which clear the handles layer
        if (snapGuides.length > 0) {
            drawGuides(paperScope, handlesLayer!, snapGuides, paperScope.view.zoom || 1);
        }
    }

    // Double-click detection state
    let lastClickTime = 0;
    let lastClickPoint: paper.Point | null = null;
    const DOUBLE_CLICK_THRESHOLD = 300; // ms
    const DOUBLE_CLICK_DISTANCE = 5; // px

    // Undo/Redo history
    let undoStack: string[] = [];
    let redoStack: string[] = [];
    const MAX_HISTORY = 50;

    function saveState() {
        if (!paperScope) return;
        const drawingLayer = paperScope.project.layers.find(l => l.name === 'drawing');
        if (!drawingLayer) return;
        undoStack.push(drawingLayer.exportJSON());
        if (undoStack.length > MAX_HISTORY) undoStack.shift();
        redoStack = []; // Clear redo on new action

        // Dirty-tracking (auto-save only for already-saved skisser)
        isDirty = true;
        if (currentSkisse) {
            scheduleAutoSave();
        }
    }

    // --- Auto-save ---
    function scheduleAutoSave() {
        if (autoSaveTimer) clearTimeout(autoSaveTimer);
        autoSaveTimer = setTimeout(() => {
            if (isDirty && currentSkisse) {
                performSave();
            }
        }, 20000); // 20 second debounce
    }

    function startForceSaveInterval() {
        if (forceSaveInterval) clearInterval(forceSaveInterval);
        forceSaveInterval = setInterval(() => {
            if (isDirty && currentSkisse) {
                // Cancel pending debounced auto-save to avoid double save
                if (autoSaveTimer) { clearTimeout(autoSaveTimer); autoSaveTimer = null; }
                performSave();
            }
        }, 300000); // 5 minutes
    }

    // --- Persistence via SkisseStoragePort / onSaveSvg ---
    async function buildCurrentPayload() {
        const dl = getDrawingLayer();
        if (!dl || !paperScope) return {};
        const json = serializeDrawingToJson(dl, exportBg, exportBgCustomColor);
        const svg = exportPaperLayerToSvg(dl, exportBg as BackgroundMode, exportBgCustomColor);
        const pngBlob = await generatePngBlob();
        return { json, svg, pngBlob };
    }

    async function performSave() {
        if (!paperScope || isSaving) return;
        if (!storage && onSaveSvg) {
            isSaving = true;
            try {
                const dl = getDrawingLayer();
                if (dl) {
                    const svg = exportPaperLayerToSvg(dl, exportBg as BackgroundMode, exportBgCustomColor);
                    const pngBlob = await generatePngBlob();
                    await onSaveSvg(svg, { pngBlob });
                    isDirty = false;
                }
            } catch (e) {
                console.error('Save SVG failed:', e);
            } finally {
                isSaving = false;
            }
            return;
        }
        if (!currentSkisse || !storage) return;
        isSaving = true;
        try {
            const payload = await buildCurrentPayload();
            currentSkisse = await storage.update(currentSkisse.id, currentSkisse, payload);
            isDirty = false;
        } catch (e) {
            console.error('Save failed:', e);
        } finally {
            isSaving = false;
        }
    }

    async function generatePngBlob(): Promise<Blob | null> {
        if (!paperScope || !canvasEl) return null;
        return generatePngBlobModule(paperScope, canvasEl, exportBg, exportBgCustomColor);
    }

    async function loadSkisse(id: string) {
        if (!storage) return;
        try {
            if (autoSaveTimer) { clearTimeout(autoSaveTimer); autoSaveTimer = null; }

            const result = await storage.load(id);
            if (!result) return;

            currentSkisse = result.meta;
            skisseId = id;

            if (result.payload.json) {
                onImportJson(result.payload.json);
            } else if (result.payload.svg) {
                onImportSvg(result.payload.svg);
            }

            onSkisseIdChange?.(id);
            isDirty = false;
        } catch (e) {
            console.error('Failed to load skisse:', e);
        }
    }

    async function handleFirstSave(name: string, folderId: string | null, visibility: SkisseVisibility) {
        if (!storage) return;
        try {
            const id = skisseId || generateUuidIsh();
            const payload = await buildCurrentPayload();
            const skisse = await storage.create(
                {
                    id,
                    name,
                    skisseFolderId: folderId,
                    visibility,
                    user: session.user ?? '',
                    thumbnailUrl: null
                },
                payload
            );
            currentSkisse = skisse;
            skisseId = skisse.id;
            showSaveDialog = false;
            isDirty = false;
            onSkisseIdChange?.(skisseId);
            refreshSkisseList(true);

            if (pendingAfterSave) {
                const cb = pendingAfterSave;
                pendingAfterSave = null;
                cb();
            }
        } catch (e) {
            console.error('First save failed:', e);
        }
    }

    function handleSave() {
        if (!storage && onSaveSvg) {
            performSave();
            return;
        }
        if (currentSkisse) {
            performSave();
        } else if (storage) {
            showSaveDialog = true;
        }
    }

    async function handleVisibilityChange(newVisibility: SkisseVisibility) {
        if (!currentSkisse || !storage?.setVisibility) return;
        const pngBlob = await generatePngBlob();
        currentSkisse = await storage.setVisibility(currentSkisse, newVisibility, pngBlob);
    }

    async function refreshSkisseList(forceReload = false) {
        if (!storage) return;
        try {
            const result = await storage.list(forceReload);
            allSkisser = result.skisser;
            skisseFolders = result.folders;
        } catch (e) {
            console.error('Failed to refresh skisse list:', e);
        }
    }

    // --- Navigator callbacks ---
    function handleSkisseSelected(id: string) {
        if (id === currentSkisse?.id) return;
        if (isDirty) {
            showUnsavedWarning(() => loadSkisse(id));
            return;
        }
        loadSkisse(id);
    }

    let showUnsavedModal = $state(false);
    let unsavedIsNewSkisse = $state(false);
    let unsavedPendingAction: (() => void) | null = null;
    let unsavedSaveLabel = $state('Lagre');

    function showUnsavedWarning(action: () => void, saveLabel = 'Lagre') {
        unsavedIsNewSkisse = !currentSkisse;
        unsavedPendingAction = action;
        unsavedSaveLabel = saveLabel;
        showUnsavedModal = true;
    }

    function handleNewSkisse() {
        if (isDirty) {
            showUnsavedWarning(() => createNewSkisse(), 'Lagre og ny');
            return;
        }
        createNewSkisse();
    }

    function handleUnsavedDiscard() {
        showUnsavedModal = false;
        const action = unsavedPendingAction;
        unsavedPendingAction = null;
        unsavedIsNewSkisse = false;
        isDirty = false;
        if (action) action();
    }

    function handleUnsavedSave() {
        showUnsavedModal = false;
        const action = unsavedPendingAction;
        unsavedPendingAction = null;
        if (unsavedIsNewSkisse) {
            unsavedIsNewSkisse = false;
            pendingAfterSave = action;
            showSaveDialog = true;
        } else {
            performSave().then(() => { if (action) action(); });
        }
    }

    function createNewSkisse() {
        if (paperScope) {
            const drawingLayer = paperScope.project.layers.find(l => l.name === 'drawing');
            if (drawingLayer) {
                drawingLayer.removeChildren();
            }
        }
        currentSkisse = null;
        skisseId = generateUuidIsh();
        isDirty = false;
        exportBg = DEFAULT_EXPORT_BG;
        exportBgCustomColor = DEFAULT_EXPORT_BG_CUSTOM_COLOR;
        onSkisseIdChange?.(skisseId);
        clearSelection();
        undoStack = [];
        redoStack = [];
    }

    async function handleDeleteSkisse(id: string) {
        if (!storage) return;
        try {
            await storage.remove(id);
            if (currentSkisse?.id === id) {
                handleNewSkisse();
            }
            await refreshSkisseList(true);
        } catch (e) {
            console.error('Failed to delete skisse:', e);
        }
    }

    async function handleRenameSkisse(id: string, newName: string) {
        if (!storage?.renameSkisse) return;
        try {
            const skisse = allSkisser.find(s => s.id === id);
            if (skisse) {
                await storage.renameSkisse(skisse, newName);
                if (currentSkisse?.id === id) {
                    currentSkisse = { ...currentSkisse, name: newName };
                }
                await refreshSkisseList(true);
            }
        } catch (e) {
            console.error('Failed to rename skisse:', e);
        }
    }

    async function handleCreateFolder(name: string, parentId: string | null) {
        if (!storage?.createFolder) return;
        try {
            await storage.createFolder(name, parentId);
            await refreshSkisseList(true);
        } catch (e) {
            console.error('Failed to create folder:', e);
        }
    }

    async function handleRenameFolder(id: string, newName: string) {
        if (!storage?.renameFolder) return;
        try {
            const folder = skisseFolders.find(f => f.id === id);
            if (folder) {
                await storage.renameFolder(folder, newName);
                await refreshSkisseList(true);
            }
        } catch (e) {
            console.error('Failed to rename folder:', e);
        }
    }

    let showFolderNotEmptyWarning = $state(false);
    let folderNotEmptyName = $state('');

    async function handleDeleteFolder(id: string) {
        if (!storage?.deleteFolder) return;
        const hasChildSkisser = allSkisser.some(s => s.skisseFolderId === id);
        const hasChildFolders = skisseFolders.some(f => f.parentSkisseFolderId === id);

        if (hasChildSkisser || hasChildFolders) {
            const folder = skisseFolders.find(f => f.id === id);
            folderNotEmptyName = folder?.name || 'Mappe';
            showFolderNotEmptyWarning = true;
            return;
        }

        try {
            await storage.deleteFolder(id);
            await refreshSkisseList(true);
        } catch (e) {
            console.error('Failed to delete folder:', e);
        }
    }

    async function handleMoveSkisse(skisseIdParam: string, folderId: string | null) {
        if (!storage?.moveSkisse) return;
        try {
            const skisse = allSkisser.find(s => s.id === skisseIdParam);
            if (skisse) {
                await storage.moveSkisse(skisse, folderId);
                if (currentSkisse?.id === skisseIdParam) {
                    currentSkisse = { ...currentSkisse, skisseFolderId: folderId };
                }
                await refreshSkisseList(true);
            }
        } catch (e) {
            console.error('Failed to move skisse:', e);
        }
    }

    function undo() {
        if (!paperScope || undoStack.length === 0) return;
        const drawingLayer = paperScope.project.layers.find(l => l.name === 'drawing');
        if (!drawingLayer) return;

        redoStack.push(drawingLayer.exportJSON());
        const prev = undoStack.pop()!;
        drawingLayer.removeChildren();
        drawingLayer.importJSON(prev);
        clearSelection();
    }

    function redo() {
        if (!paperScope || redoStack.length === 0) return;
        const drawingLayer = paperScope.project.layers.find(l => l.name === 'drawing');
        if (!drawingLayer) return;

        undoStack.push(drawingLayer.exportJSON());
        const next = redoStack.pop()!;
        drawingLayer.removeChildren();
        drawingLayer.importJSON(next);
        clearSelection();
    }

    function onUndo() { undo(); }
    function onRedo() { redo(); }
    async function onExportPng() {
        const blob = await generatePngBlob();
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = 'skisse-diagram.png';
        link.href = url;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    function onExportJson() {
        if (!paperScope) return;
        const drawingLayer = paperScope.project.layers.find(l => l.name === 'drawing');
        if (!drawingLayer) return;
        exportJson(drawingLayer, exportBg, exportBgCustomColor);
    }

    function onImportJson(jsonString: string) {
        if (!paperScope) return;
        const drawingLayer = paperScope.project.layers.find(l => l.name === 'drawing');
        if (!drawingLayer) return;

        redoStack = [];
        const result = importJson(drawingLayer, jsonString, undoStack, MAX_HISTORY);
        if (result) {
            exportBg = result.exportBg;
            exportBgCustomColor = result.exportBgCustomColor;
        }

        // Clear selection since items may have changed
        clearSelection();
    }

    function onExportSvg() {
        const dl = getDrawingLayer();
        if (!dl) return;
        const svg = exportPaperLayerToSvg(dl, exportBg as BackgroundMode, exportBgCustomColor);
        const name = (currentSkisse?.name || 'skisse-diagram').replace(/[^a-zA-Z0-9_-]/g, '_');
        downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${name}.svg`);
    }

    function onImportSvg(svgString: string) {
        if (!paperScope) return;
        const dl = getDrawingLayer();
        if (!dl) return;
        undoStack.push(dl.exportJSON());
        if (undoStack.length > MAX_HISTORY) undoStack.shift();
        redoStack = [];

        const scene = svgToScene(svgString);
        exportBg = scene.background;
        exportBgCustomColor = scene.backgroundCustomColor;
        sceneToPaperLayer(paperScope, scene);
        clearSelection();
        requestAnimationFrame(() => zoomToFit());
    }

    function createLiveController(): SkisseController {
        const getCurrentScene = () => {
            const dl = getDrawingLayer();
            if (!dl) return svgToScene('');
            return paperLayerToScene(dl, exportBg as BackgroundMode, exportBgCustomColor);
        };

        const emitDocChanged = () => {
            const snapshot = buildSnapshot(getCurrentScene());
            for (const listener of apiListeners) {
                listener({ type: 'documentChanged', snapshot });
            }
        };

        return {
            getSnapshot() {
                return buildSnapshot(getCurrentScene());
            },
            getItem(id: string): SkisseItemSummary | null {
                const snap = buildSnapshot(getCurrentScene());
                return (
                    snap.shapes.find((s) => s.id === id) ??
                    snap.arrows.find((a) => a.id === id) ??
                    snap.freeTexts.find((t) => t.id === id) ??
                    null
                );
            },
            getSelection() {
                return selectedItems.map((i) => i.data?.id).filter(Boolean);
            },
            getCapabilities() {
                return SKISSE_API_CAPABILITIES;
            },
            apply(commands: SkisseCommand[], options) {
                const current = getCurrentScene();
                const { scene: nextScene, result } = applyCommandsToScene(current, commands);
                if (result.ok && !options?.dryRun && paperScope) {
                    const dl = getDrawingLayer();
                    if (dl) {
                        undoStack.push(dl.exportJSON());
                        if (undoStack.length > MAX_HISTORY) undoStack.shift();
                        redoStack = [];
                        exportBg = nextScene.background;
                        exportBgCustomColor = nextScene.backgroundCustomColor;
                        sceneToPaperLayer(paperScope, nextScene);
                        clearSelection();
                        isDirty = true;
                        if (currentSkisse) scheduleAutoSave();
                        emitDocChanged();
                    }
                }
                return result;
            },
            loadSvg(svg: string) {
                onImportSvg(svg);
                isDirty = true;
                emitDocChanged();
                const snap = buildSnapshot(getCurrentScene());
                return {
                    ok: true,
                    appliedCount: 1,
                    createdIds: {},
                    errors: [],
                    warnings: snap.diagnostics,
                    snapshot: snap
                };
            },
            exportSvg() {
                const dl = getDrawingLayer();
                if (!dl) return sceneToSvg(svgToScene(''));
                return exportPaperLayerToSvg(dl, exportBg as BackgroundMode, exportBgCustomColor);
            },
            async exportPng() {
                return generatePngBlob();
            },
            selectItems(ids: string[]) {
                const dl = getDrawingLayer();
                if (!dl) return;
                const set = new Set(ids);
                const found = dl.children.filter((c) => !isAttachment(c) && set.has(c.data?.id));
                setSelection(found);
            },
            highlightItems(ids: string[], _durationMs?: number) {
                const dl = getDrawingLayer();
                if (!dl) return;
                const set = new Set(ids);
                const found = dl.children.filter((c) => !isAttachment(c) && set.has(c.data?.id));
                if (found.length > 0) setSelection(found);
            },
            focusItems(ids: string[]) {
                const dl = getDrawingLayer();
                if (!dl || !paperScope) return;
                const set = new Set(ids);
                const found = dl.children.filter((c) => set.has(c.data?.id));
                const bounds = getSelectionBounds(found);
                if (bounds) {
                    paperScope.view.center = bounds.center;
                    showSelectionHandles();
                }
            },
            zoomToFit() {
                zoomToFit();
            },
            subscribe(listener) {
                apiListeners.add(listener);
                return () => apiListeners.delete(listener);
            }
        };
    }

    let jsonInput: HTMLInputElement;
    let svgInput: HTMLInputElement;

    function handleRevert() {
        if (currentSkisse) {
            isDirty = false;
            loadSkisse(currentSkisse.id);
        }
    }

    function handleExportSvgForSkisse(_id: string) {
        onExportSvg();
    }

    function handleImportSvgForSkisse(_id: string) {
        svgInput.click();
    }

    function handleExportPngForSkisse(_id: string) {
        onExportPng();
    }

    function handleExportJsonForSkisse(_id: string) {
        onExportJson();
    }

    function handleImportJsonForSkisse(_id: string) {
        jsonInput.click();
    }

    function handleSvgFileInput(event: Event) {
        const input = event.target as HTMLInputElement;
        if (input.files && input.files[0]) {
            const reader = new FileReader();
            reader.onload = () => {
                onImportSvg(reader.result as string);
                input.value = '';
            };
            reader.readAsText(input.files[0]);
        }
    }

    function handleJsonFile(event: Event) {
        const input = event.target as HTMLInputElement;
        if (input.files && input.files[0]) {
            const reader = new FileReader();
            reader.onload = () => {
                onImportJson(reader.result as string);
                input.value = '';
            };
            reader.readAsText(input.files[0]);
        }
    }

    function onImageUpload(file: File) {
        if (!paperScope) return;
        importImage(paperScope, file, saveState);
    }

    // Delete every selected item, each with its text raster and text background
    function onDelete() {
        if (selectedItems.length === 0) return;
        const dl = getDrawingLayer();
        for (const item of selectedItems) {
            removeWithAttachments(dl, item);
        }
        clearSelection();
        saveState();
    }

    // Z-ordering handlers
    function handleBringToFront() {
        if (selectedItems.length === 0) return;
        for (const item of selectedItems) item.bringToFront();
        saveState();
    }
    function handleSendToBack() {
        if (selectedItems.length === 0) return;
        for (const item of [...selectedItems].reverse()) item.sendToBack();
        saveState();
    }
    function handleMoveForward() {
        if (selectedItems.length === 0) return;
        for (const item of [...selectedItems].reverse()) {
            if (item.nextSibling && !selectedItems.includes(item.nextSibling)) (item as any).moveAbove(item.nextSibling);
        }
        saveState();
    }
    function handleMoveBackward() {
        if (selectedItems.length === 0) return;
        for (const item of selectedItems) {
            if (item.previousSibling && !selectedItems.includes(item.previousSibling)) (item as any).moveBelow(item.previousSibling);
        }
        saveState();
    }

    // Bumped every time the panel is filled in from the selection. The two
    // $effects below compare against it so that reading the selection into the
    // panel never writes the previous selection's values back onto the items.
    let syncPanelVersion = 0;
    let lastStyleSyncVersion = 0;
    let lastRadiusSyncVersion = 0;

    /** Read the first selected item's properties into the property panel. */
    function syncPanelFromSelection() {
        if (selectedItems.length === 0) return;
        syncPanelVersion++;

        const item = selectedItems[0];
        const itemType = item.data?.type;
        const isArrow = itemType === 'arrow';
        const isRectangle = itemType === 'rectangle';
        const isText = itemType === 'text' || itemType === 'shape-text';
        panelOpacity = Math.round((item.opacity ?? 1) * 100);

        if (isArrow) {
            const group = item as any;
            const arrowLine = group.children?.[0];
            if (arrowLine?.strokeColor) panelStrokeColor = arrowLine.strokeColor.toCSS(true);
            panelStrokeWidth = arrowLine?.strokeWidth || 2;
            panelStartCap = group.data.startCap || 'none';
            panelEndCap = group.data.endCap || 'arrow';
            panelDashStyle = group.data.dashStyle || 'solid';
        } else if (isText) {
            // Text Rasters: read from data, not from item properties
            panelFillColor = item.data?.fillColor || '#000000';
            panelFontFamily = item.data?.fontFamily || 'Poppins, sans-serif';
        } else {
            const path = item as any;
            panelNoFill = !!item.data?.noFill;
            if (path.fillColor) panelFillColor = path.fillColor.toCSS(true);
            if (path.strokeColor) panelStrokeColor = path.strokeColor.toCSS(true);
            panelStrokeWidth = path.strokeWidth || 2;
            panelDashStyle = item.data?.dashStyle || 'solid';
            if (isRectangle) {
                panelCornerRadius = item.data?.cornerRadius || 0;
            }
        }
    }

    /** Write the current panel values onto one item, according to its type. */
    function applyPanelToItem(item: paper.Item) {
        const itemType = item.data?.type;
        const isText = itemType === 'text' || itemType === 'shape-text';

        // Apply opacity to all item types
        item.opacity = panelOpacity / 100;

        if (itemType === 'arrow') {
            const group = item as any;
            if (group.children?.[0]) {
                group.children[0].strokeColor = new paperScope.Color(panelStrokeColor);
                group.children[0].strokeWidth = panelStrokeWidth;
                group.children[0].dashArray = dashStyleToArray(panelDashStyle);
            }
            group.data.startCap = panelStartCap;
            group.data.endCap = panelEndCap;
            group.data.dashStyle = panelDashStyle;
            rebuildArrowCaps(group);
            if (group.data.textItemId) {
                const dl = getDrawingLayer();
                const bg = dl?.children.find(
                    (c: paper.Item) =>
                        c.data?.type === 'arrow-text-bg' && c.data?.parentTextId === group.data.textItemId
                );
                if (bg) {
                    bg.strokeColor = new paperScope.Color(panelStrokeColor);
                    bg.opacity = panelOpacity / 100;
                }
            }
            saveToolDefaults('arrow');
        } else if (isText) {
            // Re-render text raster if font or color changed
            const html = item.data?.html;
            if (html) {
                const oldFont = item.data.fontFamily || 'Poppins, sans-serif';
                const oldColor = item.data.fillColor || '#000000';
                const newFont = panelFontFamily;
                const newColor = panelFillColor;
                if (oldFont !== newFont || oldColor !== newColor) {
                    const pos = item.position.clone();
                    const opacity = item.opacity;
                    const data = { ...item.data };
                    const justify = data.justify || 'left';
                    item.remove();
                    const raster = renderRichTextToRasterFn(html, newFont, 14, newColor, justify);
                    raster.position = pos;
                    raster.opacity = opacity;
                    raster.data = data;
                    raster.data.fontFamily = newFont;
                    raster.data.fillColor = newColor;
                    replaceInSelection(item, raster);
                }
            }
            saveToolDefaults('text');
        } else {
            const path = item as any;
            path.fillColor = panelNoFill ? null : new paperScope.Color(panelFillColor);
            path.strokeColor = new paperScope.Color(panelStrokeColor);
            path.strokeWidth = panelStrokeWidth;
            path.dashArray = dashStyleToArray(panelDashStyle);
            path.data.dashStyle = panelDashStyle;
            path.data.noFill = panelNoFill;
            if (itemType) saveToolDefaults(itemType);
        }
    }

    /** Swap an item that was rebuilt from scratch for its replacement. */
    function replaceInSelection(oldItem: paper.Item, newItem: paper.Item) {
        const idx = selectedItems.indexOf(oldItem);
        if (idx !== -1) selectedItems[idx] = newItem;
    }

    // Sync panel values to every selected item
    $effect(() => {
        const items = selectedItems;
        // Read all panel values so this effect depends on each of them
        void panelFillColor; void panelStrokeColor; void panelStrokeWidth;
        void panelOpacity; void panelDashStyle; void panelNoFill;
        void panelStartCap; void panelEndCap; void panelFontFamily;

        const syncVersion = syncPanelVersion;
        if (syncVersion !== lastStyleSyncVersion) {
            // This run was triggered by syncPanelFromSelection — don't write back
            lastStyleSyncVersion = syncVersion;
            return;
        }
        if (items.length === 0 || !paperScope) return;

        for (const item of [...items]) {
            applyPanelToItem(item);
        }
    });

    let rebuildArrowCaps: (group: any) => void = () => {};
    let rebuildRectangle: (item: any, radius: number) => void = () => {};
    let renderRichTextToRasterFn: (html: string, fontFamily: string, fontSize: number, color: string, justify: string) => any = () => null;

    let cornerRadiusDebounceTimer: number | null = null;

    $effect(() => {
        const radius = panelCornerRadius;
        const items = selectedItems;

        // Always clear previous timer to prevent it firing on a different item
        if (cornerRadiusDebounceTimer !== null) {
            clearTimeout(cornerRadiusDebounceTimer);
            cornerRadiusDebounceTimer = null;
        }

        const syncVersion = syncPanelVersion;
        if (syncVersion !== lastRadiusSyncVersion) {
            lastRadiusSyncVersion = syncVersion;
            return;
        }

        // Only rectangles whose radius actually differs — rebuilding replaces the
        // path, so reacting to our own result would loop forever.
        const rectangles = items.filter(
            i => i.data?.type === 'rectangle' && (i.data.cornerRadius || 0) !== radius
        );
        if (rectangles.length === 0) return;

        cornerRadiusDebounceTimer = setTimeout(() => {
            for (const rect of rectangles) {
                if (!selectedItems.includes(rect) || rect.data?.type !== 'rectangle') continue;
                rect.data.cornerRadius = radius;
                rebuildRectangle(rect, radius);
            }
            saveToolDefaults('rectangle');
            showSelectionHandles();
        }, 300) as unknown as number;
    });

    // Cursor style based on active tool + clear snap indicators when leaving arrow tool
    $effect(() => {
        if (!canvasEl) return;
        const wrapper = canvasEl.parentElement;
        if (!wrapper) return;

        if (activeTool === 'pointer') {
            wrapper.style.cursor = 'default';
        } else {
            wrapper.style.cursor = 'crosshair';
        }

        if (activeTool !== 'arrow') {
            clearSnapIndicatorsFn();
        }

        // Drop a half-drawn rubber band when switching away from the select tool
        if (activeTool !== 'select') {
            selectionRectStart = null;
            if (selectionRectPreview) {
                selectionRectPreview.remove();
                selectionRectPreview = null;
            }
        }
    });
    let clearSnapIndicatorsFn: () => void = () => {};

    // Keyboard handling is consolidated in <svelte:window onkeydown> to avoid double-firing

    function isEditableTarget(target: EventTarget | null): boolean {
        if (!target) return false;
        if (target instanceof HTMLInputElement) return true;
        if (target instanceof HTMLTextAreaElement) return true;
        if (target instanceof HTMLSelectElement) return true;
        if (target instanceof HTMLElement && target.isContentEditable) return true;
        return false;
    }

    // Clipboard: the selection plus the text rasters attached to it
    let copiedItemsJson: string[] = [];
    let copiedItemsData: any[] = [];

    function copySelection() {
        const dl = getDrawingLayer();
        if (!dl || selectedItems.length === 0) return;
        const items = expandWithAttachments(dl, selectedItems);
        copiedItemsJson = items.map(i => i.exportJSON());
        copiedItemsData = items.map(i => JSON.parse(JSON.stringify(i.data ?? {})));
    }

    /** Place `items` 20px down-right of the originals, with fresh ids, and select them. */
    function finishPastedItems(items: paper.Item[], sourceData: any[]) {
        if (!paperScope || items.length === 0) return;
        const offset = new paperScope.Point(20, 20);
        for (const item of items) {
            item.position = item.position.add(offset);
        }
        assignFreshIds(items, sourceData, generateUuidIsh);
        setSelection(items.filter(i => !isAttachment(i)));
        saveState();
    }

    function pasteSelection() {
        const dl = getDrawingLayer();
        if (!dl || !paperScope || copiedItemsJson.length === 0) return;
        dl.activate();
        const pasted = copiedItemsJson
            .map(json => dl.importJSON(json) as paper.Item)
            .filter((item): item is paper.Item => !!item);
        finishPastedItems(pasted, copiedItemsData);
    }

    function duplicateSelection() {
        const dl = getDrawingLayer();
        if (!dl || !paperScope || selectedItems.length === 0) return;
        dl.activate();
        const originals = expandWithAttachments(dl, selectedItems);
        const sourceData = originals.map(i => JSON.parse(JSON.stringify(i.data ?? {})));
        finishPastedItems(originals.map(i => i.clone()), sourceData);
    }

    function selectAll() {
        const dl = getDrawingLayer();
        if (!dl) return;
        setSelection(dl.children.filter((c: paper.Item) => !isAttachment(c)));
    }

    /** Arrow-key nudge: move the whole selection, arrows and labels included. */
    function nudgeSelection(dx: number, dy: number) {
        if (!paperScope || selectedItems.length === 0) return;
        moveSelectionBy(new paperScope.Point(dx, dy));
        showSelectionHandles();
        saveState();
    }

    function handleDragOver(event: DragEvent) {
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = 'copy';
        }
    }

    function handleDrop(event: DragEvent) {
        event.preventDefault();
        if (!paperScope || !event.dataTransfer?.files?.[0]) return;

        const file = event.dataTransfer.files[0];
        if (file.name.toLowerCase().endsWith('.svg') || file.type === 'image/svg+xml') {
            const reader = new FileReader();
            reader.onload = () => {
                if (typeof reader.result === 'string') {
                    onImportSvg(reader.result);
                    isDirty = true;
                }
            };
            reader.readAsText(file);
            return;
        }
        if (file.name.toLowerCase().endsWith('.json') || file.type === 'application/json') {
            const reader = new FileReader();
            reader.onload = () => {
                if (typeof reader.result === 'string') {
                    onImportJson(reader.result);
                    isDirty = true;
                }
            };
            reader.readAsText(file);
            return;
        }
        if (!file.type.startsWith('image/')) return;

        // Convert drop position to Paper.js canvas coordinates
        const canvasRect = canvasEl.getBoundingClientRect();
        const viewPoint = new paperScope.Point(
            event.clientX - canvasRect.left,
            event.clientY - canvasRect.top
        );
        const canvasPoint = paperScope.view.viewToProject(viewPoint);

        const reader = new FileReader();
        reader.onload = () => {
            const raster = new paperScope.Raster(reader.result as string);
            raster.position = canvasPoint;
            raster.data.type = 'image';
            raster.data.id = generateUuidIsh();
            raster.onLoad = () => {
                const maxDim = Math.min(paperScope.view.size.width, paperScope.view.size.height) * 0.5;
                if (raster.width > maxDim || raster.height > maxDim) {
                    const scale = maxDim / Math.max(raster.width, raster.height);
                    raster.scale(scale);
                }
                saveState();
            };
        };
        reader.readAsDataURL(file);
    }

    // Load user's skisse list when authenticated and storage is provided
    let hasLoadedSkisseData = false;
    $effect(() => {
        if (storage && session?.authenticated && !hasLoadedSkisseData) {
            hasLoadedSkisseData = true;
            refreshSkisseList();
            startForceSaveInterval();
        }
    });

    onMount(async () => {
        window.addEventListener('beforeunload', handleBeforeUnload);

        const paper = (await import('paper')).default;
        paperScope = new paper.PaperScope();
        paperScope.setup(canvasEl);

        const drawingLayer = new paperScope.Layer();
        drawingLayer.name = 'drawing';
        drawingLayer.activate();

        handlesLayer = new paperScope.Layer();
        handlesLayer.name = 'handles';
        drawingLayer.activate();

        // Load initial content: SVG prop -> JSON prop -> storage id -> new blank sketch
        const targetId = initialSkisseId || requestedId;
        if (initialSvg) {
            onImportSvg(initialSvg);
            isDirty = false;
        } else if (initialJson) {
            onImportJson(initialJson);
            isDirty = false;
        } else if (targetId && storage) {
            loadSkisse(targetId);
        } else {
            skisseId = generateUuidIsh();
            onSkisseIdChange?.(skisseId);
        }

        onReady?.(createLiveController());

        // --- Shape drawing tool ---
        const drawTool = new paperScope.Tool();
        let startPoint: paper.Point | null = null;
        let previewItem: paper.Item | null = null;
        let drawingToolAtStart: string | null = null;

        // Arrow-tool state
        let arrowStartPoint: paper.Point | null = null;
        let arrowFromConnection: { item: paper.Item; point: paper.Point; side: string } | null = null;
        let arrowPreview: paper.Item | null = null;

        const snapManager = createSnapManager(paperScope, handlesLayer!);

        function findNearestConnectionPoint(point: paper.Point, excludeItem?: paper.Item) {
            return findNearestConnectionPointUtil(paperScope, point, excludeItem);
        }

        function clearSnapIndicators() { snapManager.clear(); }
        function showSnapIndicator(pt: paper.Point, snapped: boolean = false) { snapManager.show(pt, snapped); }
        function showConnectionPointsNear(point: paper.Point, excludeItem?: paper.Item) { snapManager.showNear(point, excludeItem); }

        function createArrow(from: paper.Point, to: paper.Point, bendOffset?: paper.Point): paper.Group {
            const defaults = getToolDefaults('arrow');
            return createArrowUtil(paperScope, from, to, {
                stroke: defaults.stroke,
                strokeWidth: defaults.strokeWidth,
                startCap: defaults.startCap ?? 'none',
                endCap: defaults.endCap ?? 'arrow',
                opacity: defaults.opacity,
                dashStyle: defaults.dashStyle ?? 'solid',
            }, generateUuidIsh(), bendOffset);
        }

        function _rebuildArrowCaps(group: paper.Group) {
            rebuildArrowCapsUtil(paperScope, group);
        }
        rebuildArrowCaps = _rebuildArrowCaps;

        function _rebuildRectangle(item: paper.Item, radius: number) {
            const oldPath = item as paper.Path;
            const bounds = oldPath.bounds.clone();
            const fill = oldPath.fillColor;
            const stroke = oldPath.strokeColor;
            const sw = oldPath.strokeWidth;
            const data = { ...oldPath.data };

            // Create new rectangle path with the radius
            const newPath = radius > 0
                ? new paperScope.Path.Rectangle({ rectangle: bounds, radius: radius })
                : new paperScope.Path.Rectangle(bounds);

            newPath.fillColor = fill;
            newPath.strokeColor = stroke;
            newPath.strokeWidth = sw;
            newPath.data = data;
            newPath.data.type = 'rectangle';
            newPath.data.cornerRadius = radius;

            // Replace in layer
            oldPath.replaceWith(newPath);

            // Keep the selection pointing at the rebuilt path
            replaceInSelection(item, newPath);
        }
        rebuildRectangle = _rebuildRectangle;

        function updateArrowGeometry(group: paper.Group, newFrom: paper.Point, newTo: paper.Point) {
            updateArrowGeometryUtil(paperScope, group, newFrom, newTo);
        }

        function createPreview(from: paper.Point, to: paper.Point): paper.Item | null {
            return createShapePreview(paperScope, activeTool, from, to);
        }

        function createFinalShape(from: paper.Point, to: paper.Point): paper.Item | null {
            const defaults = getToolDefaults(activeTool);
            return createFinalShapeFromModule(paperScope, activeTool, from, to, defaults, generateUuidIsh());
        }

        // --- Pointer-tool helper functions ---

        clearSnapIndicatorsFn = clearSnapIndicators;

        function updateHandles() {
            showSelectionHandles();
        }

        function resizeItem(item: paper.Item, handleType: string, point: paper.Point, keepAspect: boolean = false) {
            const bounds = item.bounds;
            let newBounds: paper.Rectangle | null = null;

            switch (handleType) {
                case 'top-left':
                    newBounds = new paperScope.Rectangle(point, bounds.bottomRight);
                    break;
                case 'top':
                    newBounds = new paperScope.Rectangle(
                        new paperScope.Point(bounds.left, point.y), bounds.bottomRight);
                    break;
                case 'top-right':
                    newBounds = new paperScope.Rectangle(
                        new paperScope.Point(bounds.left, point.y),
                        new paperScope.Point(point.x, bounds.bottom));
                    break;
                case 'left':
                    newBounds = new paperScope.Rectangle(
                        new paperScope.Point(point.x, bounds.top), bounds.bottomRight);
                    break;
                case 'right':
                    newBounds = new paperScope.Rectangle(
                        bounds.topLeft, new paperScope.Point(point.x, bounds.bottom));
                    break;
                case 'bottom-left':
                    newBounds = new paperScope.Rectangle(
                        new paperScope.Point(point.x, bounds.top),
                        new paperScope.Point(bounds.right, point.y));
                    break;
                case 'bottom':
                    newBounds = new paperScope.Rectangle(
                        bounds.topLeft, new paperScope.Point(bounds.right, point.y));
                    break;
                case 'bottom-right':
                    newBounds = new paperScope.Rectangle(bounds.topLeft, point);
                    break;
            }

            if (newBounds && newBounds.width > 5 && newBounds.height > 5) {
                if (keepAspect) {
                    const aspect = bounds.width / bounds.height;
                    const isCorner = handleType.includes('-');
                    if (isCorner) {
                        // Constrain to aspect ratio using the larger dimension
                        if (newBounds.width / aspect > newBounds.height) {
                            const h = newBounds.width / aspect;
                            if (handleType.startsWith('top')) {
                                newBounds = new paperScope.Rectangle(
                                    new paperScope.Point(newBounds.left, newBounds.bottom - h),
                                    new paperScope.Point(newBounds.right, newBounds.bottom));
                            } else {
                                newBounds = new paperScope.Rectangle(
                                    newBounds.topLeft,
                                    new paperScope.Point(newBounds.right, newBounds.top + h));
                            }
                        } else {
                            const w = newBounds.height * aspect;
                            if (handleType.endsWith('left')) {
                                newBounds = new paperScope.Rectangle(
                                    new paperScope.Point(newBounds.right - w, newBounds.top),
                                    newBounds.bottomRight);
                            } else {
                                newBounds = new paperScope.Rectangle(
                                    newBounds.topLeft,
                                    new paperScope.Point(newBounds.left + w, newBounds.bottom));
                            }
                        }
                    } else {
                        // Edge handles: adjust the perpendicular dimension
                        if (handleType === 'top' || handleType === 'bottom') {
                            const w = newBounds.height * aspect;
                            const cx = newBounds.center.x;
                            newBounds = new paperScope.Rectangle(
                                new paperScope.Point(cx - w / 2, newBounds.top),
                                new paperScope.Point(cx + w / 2, newBounds.bottom));
                        } else {
                            const h = newBounds.width / aspect;
                            const cy = newBounds.center.y;
                            newBounds = new paperScope.Rectangle(
                                new paperScope.Point(newBounds.left, cy - h / 2),
                                new paperScope.Point(newBounds.right, cy + h / 2));
                        }
                    }
                }
                if (newBounds.width > 5 && newBounds.height > 5) {
                    item.bounds = newBounds;
                }
            }
        }

        // --- Rich text editing (delegated to module) ---
        const textCtx: TextEditingContext = {
            paperScope,
            canvasEl,
            getDrawingLayer: () => paperScope.project.layers.find(l => l.name === 'drawing'),
        };

        function renderRichTextToRaster(html: string, fontFamily: string, fontSize: number, color: string, justify: string): paper.Raster {
            return renderRichTextToRasterModule(paperScope, html, fontFamily, fontSize, color, justify);
        }
        renderRichTextToRasterFn = renderRichTextToRaster;

        function createTextOverlay(canvasPoint: paper.Point) {
            createTextOverlayModule(textCtx, canvasPoint, getToolDefaults, saveState);
        }

        function editFreeText(item: paper.Item) {
            editFreeTextModule(textCtx, item, saveState, clearSelection, (raster) => { selectSingle(raster); });
        }

        function editTextInShape(item: paper.Item) {
            editTextInShapeModule(textCtx, item, getToolDefaults, saveState);
        }

        function moveTextWithShape(item: paper.Item) {
            moveTextWithShapeModule(textCtx.getDrawingLayer, item);
        }

        function editTextOnArrow(item: paper.Item) {
            editTextOnArrowModule(textCtx, item, getToolDefaults, saveState);
        }

        function moveTextWithArrow(item: paper.Item) {
            moveTextWithArrowModule(textCtx.getDrawingLayer, item);
        }

        // --- drawTool event handlers ---

        let didDrag = false;

        /**
         * Resolve what a click actually selects: the group an arrow part
         * belongs to, or the shape/arrow a text raster is attached to.
         */
        function resolveHitItem(point: paper.Point): paper.Item | null {
            const hitResult = drawingLayer.hitTest(point, {
                fill: true,
                stroke: true,
                segments: false,
                tolerance: 5
            });
            if (!hitResult || !hitResult.item) return null;

            // Walk up to parent group if the item is inside a group (e.g. arrow)
            let hitItem = hitResult.item;
            while (hitItem.parent && hitItem.parent instanceof paperScope.Group && !(hitItem.parent instanceof paperScope.Layer)) {
                hitItem = hitItem.parent;
            }

            // If we hit a shape-text raster, resolve to its parent shape
            // so dragging moves the shape (text follows via moveTextWithShape)
            if (hitItem.data?.type === 'shape-text' && hitItem.data.parentShapeId) {
                const parentShape = drawingLayer.children.find(
                    (c: paper.Item) => c.data.id === hitItem.data.parentShapeId
                );
                if (parentShape) hitItem = parentShape;
            }

            // If we hit an arrow-text raster, resolve to its parent arrow
            if (hitItem.data?.type === 'arrow-text' && hitItem.data.parentArrowId) {
                const parentArrow = drawingLayer.children.find(
                    (c: paper.Item) => c.data.id === hitItem.data.parentArrowId
                );
                if (parentArrow) hitItem = parentArrow;
            }
            // If we hit an arrow-text background, resolve to the parent arrow
            if (hitItem.data?.type === 'arrow-text-bg' && hitItem.data.parentTextId) {
                const textItem = drawingLayer.children.find(
                    (c: paper.Item) => c.data.id === hitItem.data.parentTextId
                );
                if (textItem?.data?.parentArrowId) {
                    const parentArrow = drawingLayer.children.find(
                        (c: paper.Item) => c.data.id === textItem.data.parentArrowId
                    );
                    if (parentArrow) hitItem = parentArrow;
                }
            }

            return hitItem;
        }

        /** Click on an item: extend the selection with Shift, replace it without. */
        function selectHitItem(item: paper.Item, point: paper.Point, shiftKey: boolean) {
            if (shiftKey) {
                const wasSelected = selectedItems.includes(item);
                toggleInSelection(item);
                // Adding leaves the item under the cursor, so a drag straight
                // after the Shift-click moves the whole group
                dragOffset = wasSelected ? null : point.subtract(item.bounds.center);
                return;
            }
            if (!selectedItems.includes(item)) {
                selectSingle(item);
            }
            dragOffset = point.subtract(item.bounds.center);
        }

        drawTool.onMouseDown = (event: paper.ToolEvent) => {
            if (activeTool === 'pointer') {
                // 1. Check if click hit an interactive handle FIRST (before anything else).
                //    Selection outlines live on the same layer but aren't handles.
                if (handlesLayer) {
                    const handleHit = handlesLayer.hitTest(event.point, {
                        fill: true,
                        stroke: true,
                        tolerance: 10
                    });
                    if (handleHit && handleHit.item && handles.includes(handleHit.item)) {
                        activeHandle = handleHit.item;
                        lastClickTime = 0; // Reset double-click timer
                        return;
                    }
                }

                // Double-click detection (only for shapes that support text)
                const now = Date.now();
                const isDoubleClick = lastClickPoint &&
                    (now - lastClickTime < DOUBLE_CLICK_THRESHOLD) &&
                    event.point.getDistance(lastClickPoint) < DOUBLE_CLICK_DISTANCE;
                lastClickTime = now;
                lastClickPoint = event.point;

                // Edit the item under the cursor — it has to be part of the
                // selection already, but it may be one member of a group.
                const dblClickItem = isDoubleClick ? resolveHitItem(event.point) : null;
                if (dblClickItem && selectedItems.includes(dblClickItem)) {
                    const itemType = dblClickItem.data?.type;
                    if (itemType === 'text') {
                        editFreeText(dblClickItem);
                        return;
                    } else if (itemType === 'arrow') {
                        editTextOnArrow(dblClickItem);
                        return;
                    } else if (itemType !== 'image') {
                        // Shapes (including those with shape-text) open the in-shape text editor
                        editTextInShape(dblClickItem);
                        return;
                    }
                }

                // 2. Hit-test on the drawing layer
                const hitItem = resolveHitItem(event.point);
                if (hitItem) {
                    selectHitItem(hitItem, event.point, event.modifiers.shift);
                } else if (event.modifiers.shift) {
                    // Shift on empty space keeps the selection — just pan
                    isPanning = true;
                } else {
                    // 3. Hit nothing -> clear selection and start panning
                    clearSelection();
                    isPanning = true;
                }
                return;
            }

            if (activeTool === 'select') {
                const hitItem = resolveHitItem(event.point);
                if (hitItem) {
                    selectHitItem(hitItem, event.point, event.modifiers.shift);
                } else {
                    if (!event.modifiers.shift) clearSelection();
                    selectionRectStart = event.point;
                }
                return;
            }

            if (activeTool === 'arrow') {
                drawingToolAtStart = 'arrow';
                const startSnap = findNearestConnectionPoint(event.point);
                arrowStartPoint = startSnap ? startSnap.point : event.point;
                arrowFromConnection = startSnap || null;
                return;
            }

            if (activeTool === 'text') {
                // Text tool: do nothing on mouseDown, wait for mouseUp
                return;
            }

            drawingToolAtStart = activeTool;
            startPoint = event.point;
        };

        drawTool.onMouseDrag = (event: paper.ToolEvent) => {
            if (activeTool === 'pointer') {
                if (activeHandle && selectedItem) {
                    const handleType = activeHandle.data.handleType;
                    if (selectedItem.data.type === 'arrow' && (handleType === 'arrow-start' || handleType === 'arrow-end' || handleType === 'arrow-bend')) {
                        const group = selectedItem as paper.Group;
                        const line = group.children[0] as paper.Path;
                        clearSnapIndicators();

                        if (handleType === 'arrow-start') {
                            showConnectionPointsNear(event.point, group);
                            const snap = findNearestConnectionPoint(event.point);
                            const newFrom = snap ? snap.point : event.point;
                            const to = line.lastSegment.point;
                            updateArrowGeometry(group, newFrom, to);
                            moveTextWithArrow(selectedItem);
                            if (snap) {
                                showSnapIndicator(snap.point, true);
                                group.data.connections.fromId = snap.item.data.id;
                                group.data.connections.fromSide = snap.side;
                            } else {
                                group.data.connections.fromId = null;
                                group.data.connections.fromSide = null;
                            }
                        } else if (handleType === 'arrow-end') {
                            showConnectionPointsNear(event.point, group);
                            const snap = findNearestConnectionPoint(event.point);
                            const newTo = snap ? snap.point : event.point;
                            const from = line.firstSegment.point;
                            updateArrowGeometry(group, from, newTo);
                            moveTextWithArrow(selectedItem);
                            if (snap) {
                                showSnapIndicator(snap.point, true);
                                group.data.connections.toId = snap.item.data.id;
                                group.data.connections.toSide = snap.side;
                            } else {
                                group.data.connections.toId = null;
                                group.data.connections.toSide = null;
                            }
                        } else {
                            // Bend handle
                            const from = line.firstSegment.point;
                            const to = line.lastSegment.point;
                            const mid = from.add(to).divide(2);
                            const offset = event.point.subtract(mid);
                            group.data.bendOffset = { x: offset.x, y: offset.y };
                            updateArrowGeometry(group, from, to);
                            moveTextWithArrow(selectedItem);
                        }
                    } else {
                        // Resize via handle drag
                        resizeItem(selectedItem, handleType, event.point, event.modifiers.control || event.modifiers.command);
                        moveTextWithShape(selectedItem);
                        // Connected arrows follow the new outline — their text too
                        syncArrowsAfterMove(new Set([selectedItem.data?.id]));
                    }
                    updateHandles();
                    // Re-draw snap indicators after updateHandles (which clears handlesLayer)
                    if (handleType === 'arrow-start' || handleType === 'arrow-end') {
                        showConnectionPointsNear(event.point, selectedItem);
                        const snap = findNearestConnectionPoint(event.point);
                        if (snap) showSnapIndicator(snap.point, true);
                    }
                    didDrag = true;
                } else if (selectedItems.length > 0 && dragOffset) {
                    // A lone arrow can only be moved via its handles, not by
                    // dragging the line — in a group it moves with the rest.
                    if (selectedItems.length === 1 && selectedItems[0].data.type === 'arrow') {
                        return;
                    }
                    dragSelectionBy(event.delta);
                    didDrag = true;
                } else if (isPanning) {
                    // Pan the canvas by dragging on the background
                    const delta = event.point.subtract(event.downPoint);
                    paperScope.view.center = paperScope.view.center.subtract(delta);
                    updateGroupOverlayPosition();
                }
                return;
            }

            if (activeTool === 'select') {
                if (selectedItems.length > 0 && dragOffset) {
                    dragSelectionBy(event.delta);
                    didDrag = true;
                    return;
                }

                // Rubber band
                if (selectionRectStart) {
                    if (selectionRectPreview) selectionRectPreview.remove();
                    const prevActive = paperScope.project.activeLayer;
                    handlesLayer!.activate();
                    const z = paperScope.view.zoom || 1;
                    const rect = new paperScope.Rectangle(selectionRectStart, event.point);
                    const preview = new paperScope.Path.Rectangle(rect);
                    preview.strokeColor = new paperScope.Color('#007bff');
                    preview.strokeWidth = 1 / z;
                    preview.fillColor = new paperScope.Color('rgba(0, 123, 255, 0.08)');
                    preview.dashArray = [4 / z, 4 / z];
                    preview.data.handleType = 'selection-rect';
                    selectionRectPreview = preview;
                    prevActive.activate();
                }
                return;
            }

            if (drawingToolAtStart === 'arrow') {
                if (!arrowStartPoint) return;

                // Remove previous preview and snap indicators
                if (arrowPreview) arrowPreview.remove();
                clearSnapIndicators();

                // Show all connection points on nearby shapes
                showConnectionPointsNear(event.point);

                const endSnap = findNearestConnectionPoint(event.point);
                const endPoint = endSnap ? endSnap.point : event.point;

                // Draw temporary dashed line
                const previewLine = new paperScope.Path.Line(arrowStartPoint, endPoint);
                previewLine.strokeColor = new paperScope.Color('#000000');
                previewLine.strokeWidth = 1;
                previewLine.dashArray = [4, 4];
                arrowPreview = previewLine;

                // Highlight snapped points
                if (arrowFromConnection) {
                    showSnapIndicator(arrowStartPoint, true);
                }
                if (endSnap) {
                    showSnapIndicator(endSnap.point, true);
                }

                return;
            }

            if (!startPoint) return;
            if (previewItem) previewItem.remove();
            previewItem = createPreview(startPoint, event.point);
        };

        drawTool.onMouseUp = (event: paper.ToolEvent) => {
            if (activeTool === 'pointer') {
                clearSnapIndicators();
                clearGuides(handlesLayer!);
                if (didDrag) {
                    saveState();
                    didDrag = false;
                }
                activeHandle = null;
                dragOffset = null;
                isPanning = false;
                updateHandles();
                return;
            }

            if (activeTool === 'select') {
                clearGuides(handlesLayer!);
                if (didDrag) {
                    saveState();
                    didDrag = false;
                }
                dragOffset = null;

                if (selectionRectStart) {
                    const rect = new paperScope.Rectangle(selectionRectStart, event.point);
                    if (selectionRectPreview) {
                        selectionRectPreview.remove();
                        selectionRectPreview = null;
                    }
                    selectionRectStart = null;

                    if (rect.width > 2 && rect.height > 2) {
                        const matched = collectItemsInRect(drawingLayer, rect);
                        if (event.modifiers.shift) {
                            const combined = [...selectedItems];
                            for (const item of matched) {
                                if (!combined.includes(item)) combined.push(item);
                            }
                            setSelection(combined);
                        } else {
                            setSelection(matched);
                        }
                    }
                }
                updateHandles();
                // One marquee is normally all you want — hand the pointer back,
                // unless the tool was locked by double-clicking it.
                revertToolIfNotLocked();
                return;
            }

            if (activeTool === 'text') {
                createTextOverlay(event.point);
                revertToolIfNotLocked();
                return;
            }

            if (drawingToolAtStart === 'arrow') {
                if (arrowPreview) arrowPreview.remove();
                clearSnapIndicators();

                if (!arrowStartPoint) {
                    drawingToolAtStart = null;
                    return;
                }

                const endSnap = findNearestConnectionPoint(event.point);
                const endPoint = endSnap ? endSnap.point : event.point;

                // Only create arrow if there is meaningful distance
                if (arrowStartPoint.getDistance(endPoint) > 5) {
                    const group = createArrow(arrowStartPoint, endPoint);

                    if (arrowFromConnection) {
                        group.data.connections.fromId = arrowFromConnection.item.data.id;
                        group.data.connections.fromSide = arrowFromConnection.side;
                    }
                    if (endSnap) {
                        group.data.connections.toId = endSnap.item.data.id;
                        group.data.connections.toSide = endSnap.side;
                    }
                    saveState();

                    // selectSingle reads the new arrow into the panel, which also
                    // stops the style $effect from applying the previous selection's values
                    selectSingle(group);
                }

                arrowStartPoint = null;
                arrowFromConnection = null;
                arrowPreview = null;
                drawingToolAtStart = null;
                revertToolIfNotLocked();
                return;
            }

            if (!startPoint) {
                drawingToolAtStart = null;
                return;
            }
            if (previewItem) previewItem.remove();

            const newShape = createFinalShape(startPoint, event.point);
            saveState();

            if (newShape) {
                selectSingle(newShape);
            }

            startPoint = null;
            previewItem = null;
            drawingToolAtStart = null;
            revertToolIfNotLocked();
        };

        // Show connection points on hover when arrow tool is active
        drawTool.onMouseMove = (event: paper.ToolEvent) => {
            if (activeTool === 'arrow') {
                clearSnapIndicators();
                showConnectionPointsNear(event.point);
            }
        };

        // Save initial empty state for undo
        saveState();

        // Sync Paper.js viewSize when canvas wrapper resizes (e.g. panel toggle, window resize)
        resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect;
                if (width > 0 && height > 0 && paperScope?.view) {
                    paperScope.view.viewSize = new paperScope.Size(width, height);
                    updateGroupOverlayPosition();
                }
            }
        });
        resizeObserver.observe(canvasEl.parentElement!);
    });

    let resizeObserver: ResizeObserver | null = null;

    // Warn user about unsaved changes when leaving the page
    function handleBeforeUnload(e: BeforeUnloadEvent) {
        if (isDirty && currentSkisse) {
            e.preventDefault();
        }
    }

    onDestroy(() => {
        // Clean up auto-save timers
        if (autoSaveTimer) clearTimeout(autoSaveTimer);
        if (forceSaveInterval) clearInterval(forceSaveInterval);
        if (resizeObserver) resizeObserver.disconnect();

        window.removeEventListener('beforeunload', handleBeforeUnload);

        if (paperScope && paperScope.project) {
            paperScope.project.clear();
        }
    });
</script>

<svelte:window onkeydown={(e) => {
    // Save (Ctrl+S) — handled before editableTarget check so it works everywhere
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (isAuthenticated) {
            handleSave();
        }
        return;
    }

    if (isEditableTarget(e.target)) return;

    // Hurtigtast-oversikten
    if (e.key === '?') {
        showShortcutsModal = !showShortcutsModal;
        return;
    }
    // While the list is open it owns the keyboard — nothing should happen on
    // the drawing behind it except closing the list again.
    if (showShortcutsModal) {
        if (e.key === 'Escape') showShortcutsModal = false;
        return;
    }

    if (e.key === 'Escape') {
        activeTool = 'pointer';
        toolLocked = false;
    }

    // Undo/redo
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
        return;
    }

    // Group / ungroup
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
            handleUngroup();
        } else {
            handleGroup();
        }
        return;
    }

    // Select all
    if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        e.preventDefault();
        selectAll();
        return;
    }

    // Delete
    if ((e.key === 'Delete' || e.key === 'Backspace') && hasSelection) {
        e.preventDefault();
        onDelete();
        return;
    }

    // Copy
    if ((e.ctrlKey || e.metaKey) && e.key === 'c' && hasSelection) {
        copySelection();
        return;
    }
    // Cut
    if ((e.ctrlKey || e.metaKey) && e.key === 'x' && hasSelection) {
        copySelection();
        onDelete();
        return;
    }
    // Paste
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        pasteSelection();
        return;
    }

    // Duplicate: Ctrl+D
    if ((e.ctrlKey || e.metaKey) && e.key === 'd' && !e.shiftKey && hasSelection) {
        e.preventDefault();
        duplicateSelection();
        return;
    }

    // Tool switching shortcuts
    const toolMap: Record<string, string> = {
        'f': 'rectangle', 's': 'circle', 'k': 'triangle',
        'd': 'diamond', 'l': 'arrow', 't': 'text', 'v': 'select',
    };
    if (!e.ctrlKey && !e.metaKey) {
        const tool = toolMap[e.key.toLowerCase()];
        if (tool) {
            activeTool = tool;
            toolLocked = false;
            return;
        }
    }

    // Arrow keys: nudge the selection (connected arrows follow)
    if (hasSelection && paperScope) {
        const step = nudgeStep;
        const moves: Record<string, [number, number]> = {
            'ArrowLeft': [-step, 0], 'ArrowRight': [step, 0],
            'ArrowUp': [0, -step], 'ArrowDown': [0, step],
        };
        const move = moves[e.key];
        if (move) {
            e.preventDefault();
            nudgeSelection(move[0], move[1]);
        }
    }
}} />

<input
    bind:this={jsonInput}
    type="file"
    accept=".json"
    style="display:none"
    onchange={handleJsonFile}
/>
<input
    bind:this={svgInput}
    type="file"
    accept=".svg,image/svg+xml"
    style="display:none"
    onchange={handleSvgFileInput}
/>

<div class="skisse-layout" style="height:{height}">
    {#if fileNavigatorEnabled}
        <SkisseFileNavigator
            currentSkisseId={currentSkisse?.id || initialSkisseId || requestedId || ''}
            skisser={allSkisser}
            folders={skisseFolders}
            bind:panelOpen={showFileNavigator}
            onSkisseSelected={handleSkisseSelected}
            onNewSkisse={handleNewSkisse}
            onDeleteSkisse={handleDeleteSkisse}
            onRenameSkisse={handleRenameSkisse}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onMoveSkisse={handleMoveSkisse}
            {isDirty}
            {isSaving}
            onSave={handleSave}
            currentSkisseName={currentSkisse?.name || ''}
            onExportSvg={handleExportSvgForSkisse}
            onImportSvg={handleImportSvgForSkisse}
            onExportPng={handleExportPngForSkisse}
            onExportJson={handleExportJsonForSkisse}
            onImportJson={handleImportJsonForSkisse}
            onRevert={handleRevert}
            {isAuthenticated}
        />
    {/if}
    <div class="skisse-container" class:skisse-fullscreen={isFullscreen}>
        <SkisseToolbar
            bind:activeTool
            bind:toolLocked
            {onUndo}
            {onRedo}
            {onDelete}
            {hasSelection}
            {onImageUpload}
            onSvgUpload={showToolbarFileActions ? onImportSvg : null}
            onExportSvg={showToolbarFileActions && !(!storage && onSaveSvg) ? onExportSvg : null}
            onSaveSvg={showToolbarFileActions && !storage && onSaveSvg ? performSave : null}
            {isDirty}
            {isSaving}
            {isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onExportPng={!isAuthenticated || !fileNavigatorEnabled ? onExportPng : null}
        />
        <div class="skisse-main">
        <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
        <div class="skisse-canvas-wrapper" style="background:{exportBg === 'white' ? '#ffffff' : exportBg === 'transparent' ? 'repeating-conic-gradient(#f0f0f0 0% 25%, #fafafa 0% 50%) 0 0 / 16px 16px' : exportBgCustomColor}" ondragover={handleDragOver} ondrop={handleDrop} oncontextmenu={(e) => e.preventDefault()} tabindex="0" role="application">
            <canvas bind:this={canvasEl} data-paper-resize="true">Skisse tegneflate</canvas>

            {#if showGroupOverlay}
                <div
                    class="group-overlay"
                    style="left: {groupOverlayPos.x}px; top: {groupOverlayPos.y}px;"
                >
                    {#if groupState.canGroup}
                        <button class="group-overlay-btn" onclick={handleGroup} title="Grupper valgte figurer (Ctrl+G)">
                            <Icon name="group" size={12} /> Grupper
                        </button>
                    {:else}
                        <button class="group-overlay-btn" onclick={handleUngroup} title="Løs opp gruppen (Ctrl+Shift+G)">
                            <Icon name="ungroup" size={12} /> Avgrupper
                        </button>
                    {/if}
                </div>
            {/if}

            <div class="nudge-controls" title="Piltast-steg (px)">
                <span class="nudge-icon"><Icon name="arrows-move" size={12} /></span>
                {#each nudgeOptions as opt}
                    <button
                        class="nudge-btn"
                        class:active={nudgeStep === opt}
                        onclick={() => nudgeStep = opt}
                    >
                        {opt < 1 ? opt.toFixed(1) : opt}
                    </button>
                {/each}
                <span class="nudge-unit">px</span>
            </div>
            <div class="zoom-controls">
                <button class="zoom-btn" title="Zoom inn" onclick={zoomIn} aria-label="Zoom inn">
                    <Icon name="plus" size={14} />
                </button>
                <button class="zoom-btn zoom-reset" title="Tilbakestill zoom (100%)" onclick={zoomReset}>
                    {Math.round(zoomLevel * 100)}%
                </button>
                <button class="zoom-btn" title="Zoom ut" onclick={zoomOut} aria-label="Zoom ut">
                    <Icon name="minus" size={14} />
                </button>
                <button class="zoom-btn zoom-fit" title="Vis alt innhold" onclick={zoomToFit} aria-label="Vis alt innhold">
                    <Icon name="expand" size={14} />
                </button>
            </div>
            <button
                class="shortcuts-btn"
                title="Hurtigtaster (?)"
                aria-label="Hurtigtaster"
                onclick={() => showShortcutsModal = true}
            >
                <Icon name="keyboard" size={15} />
            </button>
        </div>
        <SkissePropertyPanel
            visible={hasSelection}
            {selectionCount}
            isGroup={groupState.isWholeGroup}
            bind:fillColor={panelFillColor}
            bind:strokeColor={panelStrokeColor}
            bind:strokeWidth={panelStrokeWidth}
            bind:opacity={panelOpacity}
            isArrow={selectedItem?.data?.type === 'arrow'}
            isRectangle={selectedItem?.data?.type === 'rectangle'}
            isText={selectedItem?.data?.type === 'text' || selectedItem?.data?.type === 'shape-text'}
            bind:fontFamily={panelFontFamily}
            bind:cornerRadius={panelCornerRadius}
            bind:noFill={panelNoFill}
            bind:dashStyle={panelDashStyle}
            bind:startCap={panelStartCap}
            bind:endCap={panelEndCap}
            bind:exportBg
            bind:exportBgCustomColor
            onBringToFront={handleBringToFront}
            onSendToBack={handleSendToBack}
            onMoveForward={handleMoveForward}
            onMoveBackward={handleMoveBackward}
            {currentSkisse}
            onVisibilityChange={storage?.setVisibility ? handleVisibilityChange : null}
            {isAdmin}
            {embedHelper}
        />
    </div>
</div>
</div>

{#if showShortcutsModal}
    <SkisseShortcutsModal onClose={() => showShortcutsModal = false} />
{/if}

{#if showSaveDialog}
    <SkisseSaveDialog
        showModal={showSaveDialog}
        folders={skisseFolders}
        currentName=""
        currentFolderId={null}
        currentVisibility="PRIVATE"
        onSave={handleFirstSave}
        onClose={() => { showSaveDialog = false; pendingAfterSave = null; }}
    />
{/if}

{#if showUnsavedModal}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="unsaved-overlay" onclick={() => showUnsavedModal = false} onkeydown={(e) => { if (e.key === 'Escape') showUnsavedModal = false; }} role="button" tabindex="-1">
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions a11y_no_static_element_interactions -->
        <div class="unsaved-modal" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()} role="dialog" tabindex="-1">
            <div class="unsaved-icon">
                <Icon name="warning" size={28} />
            </div>
            <h3 class="unsaved-title">Ulagrede endringer</h3>
            <p class="unsaved-text">
                Du har endringer som ikke er lagret. Vil du lagre dem først, eller forkaste dem?
            </p>
            <div class="unsaved-actions">
                <button class="unsaved-btn unsaved-btn-cancel" onclick={() => showUnsavedModal = false}>
                    Avbryt
                </button>
                <button class="unsaved-btn unsaved-btn-discard" onclick={handleUnsavedDiscard}>
                    Forkast endringer
                </button>
                <button class="unsaved-btn unsaved-btn-save" onclick={handleUnsavedSave}>
                    <Icon name="save" size={13} /> {unsavedIsNewSkisse ? 'Lagre først' : unsavedSaveLabel}
                </button>
            </div>
        </div>
    </div>
{/if}

{#if showFolderNotEmptyWarning}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="unsaved-overlay" onclick={() => showFolderNotEmptyWarning = false} onkeydown={(e) => { if (e.key === 'Escape') showFolderNotEmptyWarning = false; }} role="button" tabindex="-1">
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions a11y_no_static_element_interactions -->
        <div class="unsaved-modal" onclick={(e) => e.stopPropagation()} onkeydown={(e) => e.stopPropagation()} role="dialog" tabindex="-1">
            <div class="unsaved-icon">
                <Icon name="warning" size={28} />
            </div>
            <h3 class="unsaved-title">Mappen er ikke tom</h3>
            <p class="unsaved-text">
                Mappen «{folderNotEmptyName}» inneholder skisser eller undermapper. Flytt eller slett innholdet først.
            </p>
            <div class="unsaved-actions">
                <button class="unsaved-btn unsaved-btn-cancel" onclick={() => showFolderNotEmptyWarning = false}>
                    OK
                </button>
            </div>
        </div>
    </div>
{/if}

<style>
    .skisse-layout {
        display: flex;
        height: calc(100vh - 110px);
    }

    .skisse-container {
        display: flex;
        flex-direction: column;
        flex: 1;
        background: var(--main-bg);
        min-width: 0;
    }

    .skisse-main {
        flex: 1;
        display: flex;
        overflow: hidden;
        position: relative;
    }

    .skisse-canvas-wrapper {
        flex: 1;
        position: relative;
        overflow: hidden;
        outline: none;
        box-shadow: inset 0 1px 3px rgba(0,0,0,0.05);
    }

    .skisse-canvas-wrapper canvas {
        width: 100%;
        height: 100%;
    }

    /* Grupper / Avgrupper, flytende over utvalget — samme uttrykk som i Vektor */
    .group-overlay {
        position: absolute;
        display: flex;
        gap: 3px;
        align-items: center;
        z-index: 70;
        pointer-events: auto;
    }
    .group-overlay-btn {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border: 1px solid #007bff;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.97);
        color: #007bff;
        font-size: 0.7rem;
        font-family: 'Poppins', sans-serif;
        cursor: pointer;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
        white-space: nowrap;
    }
    .group-overlay-btn:hover {
        background: #007bff;
        color: #fff;
    }

    /* Hurtigtaster — nede til høyre, som i Vektor */
    .shortcuts-btn {
        position: absolute;
        bottom: 0.75rem;
        right: 0.75rem;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        border: 1px solid var(--border-color);
        border-radius: var(--border-radius);
        background: var(--card-bg);
        color: var(--text-secondary);
        cursor: pointer;
        font-size: 0.85rem;
        z-index: 60;
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        transition: color 0.15s, background 0.15s;
    }
    .shortcuts-btn:hover {
        color: var(--primary-color);
        background: var(--primary-light-bg);
    }

    .zoom-controls {
        position: absolute;
        bottom: 0.75rem;
        left: 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 2px;
        z-index: 60;
        background: var(--card-bg);
        border: 1px solid var(--border-color);
        border-radius: var(--border-radius);
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        overflow: hidden;
    }
    .zoom-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 30px;
        border: none;
        background: transparent;
        color: var(--text-primary);
        cursor: pointer;
        font-size: 0.8rem;
        font-family: 'Poppins', sans-serif;
        transition: background 0.15s;
    }
    .zoom-btn:hover {
        background: var(--primary-light-bg);
    }
    .zoom-reset {
        font-size: 0.7rem;
        border-top: 1px solid var(--border-color);
        border-bottom: 1px solid var(--border-color);
    }
    .zoom-fit {
        border-top: 1px solid var(--border-color);
    }

    .nudge-controls {
        position: absolute;
        bottom: 0.75rem;
        left: 3.5rem;
        display: flex;
        align-items: center;
        gap: 1px;
        z-index: 60;
        background: var(--card-bg);
        border: 1px solid var(--border-color);
        border-radius: var(--border-radius);
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        overflow: hidden;
        padding: 0 2px;
    }
    .nudge-icon {
        font-size: 0.6rem;
        color: var(--text-secondary);
        padding: 0 4px;
    }
    .nudge-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        cursor: pointer;
        font-size: 0.65rem;
        font-family: 'Poppins', sans-serif;
        padding: 4px 5px;
        border-radius: 3px;
        transition: all 0.15s;
        line-height: 1;
    }
    .nudge-btn:hover {
        background: var(--primary-light-bg);
        color: var(--text-primary);
    }
    .nudge-btn.active {
        background: var(--primary-color);
        color: white;
        font-weight: 600;
    }
    .nudge-unit {
        font-size: 0.6rem;
        color: var(--text-secondary);
        padding: 0 3px 0 1px;
    }

    .skisse-fullscreen {
        position: fixed;
        top: 0;
        left: 0;
        width: 100vw;
        height: 100vh;
        z-index: 1000;
    }

    @media (max-width: 768px) {
        .skisse-layout {
            height: calc(100vh - 75px);
        }
    }

    /* Unsaved changes modal */
    .unsaved-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2000;
    }

    .unsaved-modal {
        background: var(--card-bg, #fff);
        border-radius: 12px;
        padding: 1.5rem 2rem;
        max-width: 420px;
        width: 90%;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
        font-family: 'Poppins', sans-serif;
        text-align: center;
    }

    .unsaved-icon {
        font-size: 2rem;
        color: #f59e0b;
        margin-bottom: 0.5rem;
    }

    .unsaved-title {
        font-size: 1.1rem;
        font-weight: 600;
        margin: 0 0 0.5rem;
        color: var(--text-primary);
    }

    .unsaved-text {
        font-size: 0.85rem;
        color: var(--text-secondary);
        margin: 0 0 0.75rem;
        line-height: 1.4;
    }

    .unsaved-actions {
        display: flex;
        gap: 0.5rem;
        justify-content: center;
        flex-wrap: wrap;
    }

    .unsaved-btn {
        padding: 0.45rem 1rem;
        border: 1px solid var(--border-color);
        border-radius: var(--border-radius);
        font-family: 'Poppins', sans-serif;
        font-size: 0.8rem;
        cursor: pointer;
        transition: background 0.15s, border-color 0.15s;
    }

    .unsaved-btn-cancel {
        background: transparent;
        color: var(--text-secondary);
    }

    .unsaved-btn-cancel:hover {
        background: var(--primary-light-bg);
    }

    .unsaved-btn-discard {
        background: transparent;
        color: var(--delete-color, #dc3545);
        border-color: var(--delete-color, #dc3545);
    }

    .unsaved-btn-discard:hover {
        background: #fde8e8;
    }

    .unsaved-btn-save {
        background: var(--primary-color);
        color: white;
        border-color: var(--primary-color);
    }

    .unsaved-btn-save:hover {
        opacity: 0.9;
    }
</style>
