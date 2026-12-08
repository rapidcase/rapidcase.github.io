import type { Config } from '../model/types';
import type { CrossSection, Manifold } from './manifold';
import type { Dims } from './dims';

/** Collects solids from each feature module before the parts are assembled. */
export interface BuildContext {
  cfg: Config;
  d: Dims;
  warnings: string[];
  /** Added to the base without clipping (flanges, embossing). */
  baseAdd: Manifold[];
  /** Internal features: clipped to the cavity and kept clear of the lid. */
  internals: Manifold[];
  /** Cut from the base only. */
  baseSub: Manifold[];
  /** Added to / cut from the lid only. */
  lidAdd: Manifold[];
  lidSub: Manifold[];
  /** Cut from every part (holes, ports, vents, engraving). */
  allSub: Manifold[];
  /** Extra printable parts. */
  extraParts: ExtraPart[];
  /** Non-printed preview helpers (board ghost). */
  ghosts: { name: string; label: string; manifold: Manifold; color: string }[];
  /** 2D footprint of corner screw bosses, so the lid lip can avoid them. */
  bossFootprint: CrossSection | null;
}

export interface ExtraPart {
  name: string;
  label: string;
  /** Solid in assembled position (for the preview). */
  manifold: Manifold;
  /** Solid oriented flat for printing. */
  print: Manifold;
  color: string;
  /**
   * How the preview positions the part: 'lid' moves with the lid, 'between'
   * sits between base and lid (gasket), 'aside' is already placed beside the box,
   * 'pin' is the hinge pin (moves with the lid, set apart from it when the parts are separated).
   */
  place: PartPlace;
}

export type PartPlace = 'lid' | 'between' | 'aside' | 'pin';
