// Bundled font file URLs, loaded on demand by the geometry worker.
import roboto from '@fontsource/roboto/files/roboto-latin-700-normal.woff?url';
import montserrat from '@fontsource/montserrat/files/montserrat-latin-700-normal.woff?url';
import oswald from '@fontsource/oswald/files/oswald-latin-700-normal.woff?url';
import robotoMono from '@fontsource/roboto-mono/files/roboto-mono-latin-700-normal.woff?url';
import allertaStencil from '@fontsource/allerta-stencil/files/allerta-stencil-latin-400-normal.woff?url';

export const FONT_URLS: Record<string, string> = {
  roboto,
  montserrat,
  oswald,
  'roboto-mono': robotoMono,
  'allerta-stencil': allertaStencil,
};
