import type { ExportOptions } from '../canvas/exporter';
import { readFlag, saveFlag } from '../ui/preference';

// How this browser exports images: System design diagrams with their Legend unless it is
// turned off, every Diagram on white unless a transparent background is chosen.
const LEGEND_KEY = 'simple-modelisation:export-legend';
const TRANSPARENT_KEY = 'simple-modelisation:export-transparent';

export const readExportOptions = (): ExportOptions => ({
	legend: readFlag(LEGEND_KEY),
	transparent: readFlag(TRANSPARENT_KEY, false)
});

export function saveExportOptions({ legend, transparent }: ExportOptions): void {
	saveFlag(LEGEND_KEY, legend);
	saveFlag(TRANSPARENT_KEY, transparent);
}
