import buildInfo from '../../public/wasm/build-info.json';

/**
 * The dol release the browser compiler in public/wasm was built from.
 * packages/dol-wasm/build.sh writes it to build-info.json from the dol crate
 * it compiled, so pages never type a DOL version by hand
 * (tests/dol-examples/no-hand-typed-version.test.mjs).
 */
export const DOL_VERSION: string = buildInfo.dol_version;
