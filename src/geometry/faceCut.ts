// Cutters and raised shapes placed on a face (see faces.ts for the frames).

import type { Face } from '../model/types';
import type { CrossSection, Manifold } from './manifold';
import type { Dims } from './dims';
import { CUT_MARGIN } from './constants';
import { faceInfo } from './faces';
import { prism } from './shapes';

/** Move a solid built in a face's local frame onto that face. */
export function placeOnFace(m: Manifold, face: Face, d: Dims): Manifold {
  const f = faceInfo(face, d);
  return m.rotate(f.rot).translate(f.origin);
}

/** A through-cutter: the section extruded through the face material. */
export function throughCutter(cs: CrossSection, face: Face, d: Dims, extraDepth = 0): Manifold {
  const t = faceInfo(face, d).thickness + CUT_MARGIN + extraDepth;
  return placeOnFace(prism(cs, -t, CUT_MARGIN), face, d);
}

/** A cutter from the outside surface down to `depth`. */
export function engraveCutter(cs: CrossSection, face: Face, d: Dims, depth: number): Manifold {
  return placeOnFace(prism(cs, -depth, CUT_MARGIN), face, d);
}

/** A solid raised `height` above the outside surface (slightly sunk in to fuse). */
export function embossSolid(cs: CrossSection, face: Face, d: Dims, height: number): Manifold {
  return placeOnFace(prism(cs, -0.2, height), face, d);
}

/** A pocket cut from the inside surface outwards by `depth`. */
export function insidePocket(cs: CrossSection, face: Face, d: Dims, depth: number): Manifold {
  const t = faceInfo(face, d).thickness;
  return placeOnFace(prism(cs, -t - CUT_MARGIN - 2, -t + depth), face, d);
}
