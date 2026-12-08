// Geometry constants, defined in one place.

/**
 * Default gap between mating parts (lid lip, snap grooves, sliding rails,
 * hinge knuckles, gasket). Works for most FDM printers with a 0.4 mm nozzle.
 * Users can override it per design under Enclosure > Advanced.
 */
export const DEFAULT_CLEARANCE = 0.2;

/** Extra depth added to cutters so booleans cut cleanly through faces. */
export const CUT_MARGIN = 0.5;

/** Thinnest wall that prints reliably with a 0.4 mm nozzle. */
export const MIN_WALL = 0.8;

/** Standard PCB thickness. */
export const PCB_THICKNESS = 1.6;

/** Target length of one segment on curved edges (smaller = smoother, slower). */
export const ARC_SEGMENT_LENGTH = 0.25;
