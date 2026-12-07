// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

export type SkisseLocale = 'no' | 'en';

export interface SkisseTexts {
	appName: string;
	tagline: string;
	newSkisse: string;
	save: string;
	saving: string;
	saved: string;
	unsavedChanges: string;
	unsavedPrompt: string;
	cancel: string;
	discardChanges: string;
	saveFirst: string;
	exportSvg: string;
	importSvg: string;
	exportPng: string;
	exportJson: string;
	importJson: string;
	openFile: string;
	saveFile: string;
	editInSkisse: string;
	close: string;
	group: string;
	ungroup: string;
	shortcuts: string;
	zoomIn: string;
	zoomOut: string;
	zoomReset: string;
	zoomToFit: string;
	fullscreen: string;
	exitFullscreen: string;
	undo: string;
	redo: string;
	deleteSelected: string;
	uploadImage: string;
}

export const NB_TEXTS: SkisseTexts = {
	appName: 'Skisse',
	tagline: 'Diagram og SVG',
	newSkisse: 'Ny skisse',
	save: 'Lagre',
	saving: 'Lagrer...',
	saved: 'Lagret',
	unsavedChanges: 'Ulagrede endringer',
	unsavedPrompt: 'Du har endringer som ikke er lagret. Vil du lagre dem først, eller forkaste dem?',
	cancel: 'Avbryt',
	discardChanges: 'Forkast endringer',
	saveFirst: 'Lagre først',
	exportSvg: 'Eksporter SVG',
	importSvg: 'Importer SVG',
	exportPng: 'Last ned PNG',
	exportJson: 'Eksporter JSON',
	importJson: 'Importer JSON',
	openFile: 'Åpne SVG/JSON',
	saveFile: 'Lagre SVG',
	editInSkisse: 'Rediger i Skisse',
	close: 'Lukk',
	group: 'Grupper',
	ungroup: 'Avgrupper',
	shortcuts: 'Hurtigtaster',
	zoomIn: 'Zoom inn',
	zoomOut: 'Zoom ut',
	zoomReset: 'Tilbakestill zoom (100%)',
	zoomToFit: 'Vis alt innhold',
	fullscreen: 'Fullskjerm',
	exitFullscreen: 'Avslutt fullskjerm',
	undo: 'Angre (Ctrl+Z)',
	redo: 'Gjør om (Ctrl+Y)',
	deleteSelected: 'Slett valgt objekt (Delete)',
	uploadImage: 'Last opp bilde'
};

export const EN_TEXTS: SkisseTexts = {
	appName: 'Skisse',
	tagline: 'Diagrams & SVG',
	newSkisse: 'New sketch',
	save: 'Save',
	saving: 'Saving...',
	saved: 'Saved',
	unsavedChanges: 'Unsaved changes',
	unsavedPrompt: 'You have unsaved changes. Save them first or discard them?',
	cancel: 'Cancel',
	discardChanges: 'Discard changes',
	saveFirst: 'Save first',
	exportSvg: 'Export SVG',
	importSvg: 'Import SVG',
	exportPng: 'Download PNG',
	exportJson: 'Export JSON',
	importJson: 'Import JSON',
	openFile: 'Open SVG/JSON',
	saveFile: 'Save SVG',
	editInSkisse: 'Edit in Skisse',
	close: 'Close',
	group: 'Group',
	ungroup: 'Ungroup',
	shortcuts: 'Shortcuts',
	zoomIn: 'Zoom in',
	zoomOut: 'Zoom out',
	zoomReset: 'Reset zoom (100%)',
	zoomToFit: 'Zoom to fit',
	fullscreen: 'Fullscreen',
	exitFullscreen: 'Exit fullscreen',
	undo: 'Undo (Ctrl+Z)',
	redo: 'Redo (Ctrl+Y)',
	deleteSelected: 'Delete selected (Delete)',
	uploadImage: 'Upload image'
};
