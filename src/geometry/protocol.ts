// Messages between the interface and the geometry worker.

import type { Config } from '../model/types';
import type { Dims } from './dims';
import type { PartRole } from './build';
import type { PartPlace } from './context';

export interface ExportOptions {
  format: 'stl' | 'step';
  /** Part names to include. */
  parts: string[];
  /** 'print': each part laid flat for printing. 'assembled': as shown closed. */
  pose: 'print' | 'assembled';
  /** STEP: merge coplanar triangles into single faces. */
  mergeFaces: boolean;
  /** STEP: put all parts into one file (as separate bodies). */
  combine: boolean;
}

export type WorkerRequest =
  | { id: number; kind: 'preview'; config: Config }
  | { id: number; kind: 'export'; config: Config; options: ExportOptions };

export interface PreviewPart {
  name: string;
  label: string;
  role: PartRole;
  color: string;
  place: PartPlace | null;
  positions: Float32Array;
  indices: Uint32Array;
}

export interface ExportFile {
  /** File name without folder, e.g. "rapidcase-base.stl". */
  fileName: string;
  label: string;
  data: ArrayBuffer;
  watertight: boolean;
}

export type WorkerResponse =
  | { id: number; kind: 'preview'; parts: PreviewPart[]; warnings: string[]; dims: Dims; ms: number }
  | { id: number; kind: 'export'; files: ExportFile[] }
  | { id: number; kind: 'error'; message: string; userError: boolean };
