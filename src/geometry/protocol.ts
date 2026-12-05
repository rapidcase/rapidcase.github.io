// Messages between the interface and the geometry worker.

import type { Config } from '../model/types';
import type { Dims } from './dims';
import type { PartRole } from './build';
import type { PartPlace } from './context';

export type WorkerRequest = { id: number; kind: 'preview' | 'export'; config: Config };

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
  name: string;
  label: string;
  stl: ArrayBuffer;
  watertight: boolean;
}

export type WorkerResponse =
  | { id: number; kind: 'preview'; parts: PreviewPart[]; warnings: string[]; dims: Dims; ms: number }
  | { id: number; kind: 'export'; files: ExportFile[] }
  | { id: number; kind: 'error'; message: string; userError: boolean };
