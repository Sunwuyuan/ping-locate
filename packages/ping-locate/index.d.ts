export interface Point {
  lat: number;
  lon: number;
}
export interface City extends Point {
  name: string;
}
export interface Server extends Point {
  id: string;
  name?: string;
  url?: string;
  provider?: string;
  uncertaintyKm?: number;
}
export interface Sample extends Server {
  ms: number;
}
export interface Reading extends Sample {
  rangeKm: number;
}
export interface Model extends Reading {
  likelyKm: number;
  sigmaKm: number;
}
export interface Position extends Point {
  city: (City & { km: number }) | null;
  radiusKm: number;
  delayMs: number;
  inflation: number;
  fastest: Reading;
  excluded: string[];
  model: Model[];
  peak: number;
}
export interface LocationResult extends Point {
  city: string | null;
  radiusKm: number;
  replies: number;
}
export interface Progress {
  stage: "scouts" | "nearby" | "refine";
  done: number;
  total: number;
  samples: Reading[];
  position: Position | null;
}
export interface Measurement {
  samples: Reading[];
  replies: number;
  position: Position | null;
  timedOut: boolean;
  durationMs: number;
  reason: "timeout" | "insufficient" | "inconsistent" | null;
}
export interface Options {
  signal?: AbortSignal;
  timeout?: number;
  maxDuration?: number;
  concurrency?: number;
  servers?: Server[];
  cities?: City[];
  previous?: Sample[];
  ping?: (server: Server, signal: AbortSignal) => number | Promise<number>;
  onProgress?: (progress: Progress) => void;
}
export const nodes: Required<Server>[];
export function locate(options?: Options): Promise<LocationResult | null>;
export default locate;
export function measure(options?: Options): Promise<Measurement>;
export function probe(node: Server, signal?: AbortSignal): Promise<number>;
export function estimate(
  samples: Sample[],
  options?: { cities?: City[]; allowTrim?: boolean },
): Position | null;
export function distance(a: Point, b: Point): number;
export function maxRange(ms: number, slack?: number): number;
export function mergeSamples(...runs: Sample[][]): Reading[];
export function logLikelihood(model: Model[], point: Point): number;
