// Fonts for embossed and engraved text. All are open source (SIL Open Font
// License or Apache 2.0) and bundled from @fontsource packages, so no network
// access is needed. Bold, simple shapes print best at small sizes.
//
// To add a font: install its @fontsource package, add an entry here, and add
// its file URL in src/geometry/fontUrls.ts.

export interface FontOption {
  id: string;
  label: string;
  /** Path of the .woff file inside node_modules (used by tests). */
  file?: string;
}

export const FONTS: FontOption[] = [
  { id: 'roboto', label: 'Roboto Bold', file: '@fontsource/roboto/files/roboto-latin-700-normal.woff' },
  { id: 'montserrat', label: 'Montserrat Bold (wide)', file: '@fontsource/montserrat/files/montserrat-latin-700-normal.woff' },
  { id: 'oswald', label: 'Oswald Bold (condensed)', file: '@fontsource/oswald/files/oswald-latin-700-normal.woff' },
  { id: 'roboto-mono', label: 'Roboto Mono Bold', file: '@fontsource/roboto-mono/files/roboto-mono-latin-700-normal.woff' },
  { id: 'allerta-stencil', label: 'Allerta Stencil', file: '@fontsource/allerta-stencil/files/allerta-stencil-latin-400-normal.woff' },
  { id: 'simple', label: 'Simple strokes (built-in, capitals only)' },
];

export const DEFAULT_FONT = 'roboto';

export function findFont(id: string): FontOption | undefined {
  return FONTS.find((f) => f.id === id);
}
