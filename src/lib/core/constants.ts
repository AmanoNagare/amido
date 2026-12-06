/** Logical 16:9 slide stage width in CSS pixels. */
export const SLIDE_WIDTH_PX = 1280;

/** Logical 16:9 slide stage height in CSS pixels. */
export const SLIDE_HEIGHT_PX = 720;

/** Exact 16:9 aspect ratio derived from logical dimensions. */
export const SLIDE_ASPECT_RATIO = SLIDE_WIDTH_PX / SLIDE_HEIGHT_PX;

/** Exact pixel-to-inch scale factor matching 1280x720 px <-> 10x5.625 in. */
export const PX_PER_INCH = 128;

/** Standard 16:9 PowerPoint slide width in inches (LAYOUT_16x9). */
export const PPTX_WIDTH_INCHES = SLIDE_WIDTH_PX / PX_PER_INCH;

/** Standard 16:9 PowerPoint slide height in inches (LAYOUT_16x9). */
export const PPTX_HEIGHT_INCHES = SLIDE_HEIGHT_PX / PX_PER_INCH;

/** Current JSON persistence schema version. */
export const DECK_SCHEMA_VERSION = 1;
