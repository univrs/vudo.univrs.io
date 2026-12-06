// Types for verify-package.js (plain ESM so node --test runs it as is).

export declare const WORLD_ABI: 'vudo_world_v1';
export declare const CONTENT_HASH_V2_TAG: Uint8Array;
export declare const CAPABILITIES: readonly string[];

export declare class JsonNumber {
  constructor(raw: string);
  readonly raw: string;
  readonly isInteger: boolean;
}

export interface SemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
  build: string | null;
}
export interface Resources {
  memory_bytes: bigint | null;
  fuel: bigint | null;
  cpu_hint: number | null;
}
export interface WorldSection {
  exports: string[];
  fixed_hz: number;
}
export interface Presentation {
  summary: string | null;
  tags: string[];
  thumbnail: string | null;
}
export type Pricing = Record<
  | 'base_cost'
  | 'per_fuel_cost'
  | 'per_memory_byte_cost'
  | 'per_storage_read_cost'
  | 'per_storage_write_cost'
  | 'per_network_op_cost'
  | 'min_balance',
  bigint
>;
export interface Manifest {
  name: string;
  version: SemVer;
  author: string;
  description: string | null;
  license: string | null;
  repository: string | null;
  abi: string | null;
  capabilities: string[];
  pricing: Pricing | null;
  resources: Resources | null;
  world: WorldSection | null;
  presentation: Presentation | null;
  signature: string | null;
}

export type Ed25519Impl = 'webcrypto' | 'noble';
export type CheckId = 'package_hash' | 'format' | 'name' | 'manifest_signature' | 'wasm_signature' | 'world';
export interface Check {
  id: CheckId;
  label: string;
  ok: boolean;
  detail: string;
}
export interface Verification {
  ok: boolean;
  verified: boolean;
  world: boolean;
  checks: Check[];
  packageSha256: string;
  manifest: Manifest | null;
  name: string | null;
  contentHash: string | null;
  contentHashKind: 'legacy' | 'v2' | null;
  wasm: Uint8Array | null;
  wasmSha256: string | null;
  ed25519: Ed25519Impl;
}

export declare function parseJsonExact(text: string): any;
export declare function readManifest(m: any, path?: string): Manifest;
export declare function versionString(v: SemVer): string;
export declare function spiritName(m: Manifest): string;
export declare function rustF64Debug(x: number): string;
export declare function contentHashKind(m: Manifest): 'legacy' | 'v2';
export declare function contentHashPreimage(m: Manifest): Uint8Array;
export declare function sha256(b: Uint8Array): Promise<Uint8Array>;
export declare function toHex(b: Uint8Array): string;
export declare function decodeBase64Strict(s: string): Uint8Array | null;
export declare function hasWebCryptoEd25519(): Promise<boolean>;
export declare function ed25519Verify(sig: Uint8Array, msg: Uint8Array, pk: Uint8Array, impl: Ed25519Impl): Promise<boolean>;
export declare function verifyPackage(
  bytes: Uint8Array,
  opts?: { expectHash?: string | null; expectName?: string | null; ed25519?: Ed25519Impl },
): Promise<Verification>;
