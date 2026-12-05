import { useMemo } from 'react';
import type { Config, Face } from '../model/types';
import { deriveDims, type Dims } from '../geometry/dims';
import { FACES, FACE_LABELS } from '../geometry/faces';

export function useDims(cfg: Config): Dims | null {
  return useMemo(() => {
    try {
      return deriveDims(cfg);
    } catch {
      return null;
    }
  }, [cfg]);
}

export const FACE_OPTIONS: { value: Face; label: string }[] = FACES.map((f) => ({ value: f, label: FACE_LABELS[f] }));
export const SIDE_FACE_OPTIONS = FACE_OPTIONS.filter((f) => f.value !== 'lid' && f.value !== 'bottom');
