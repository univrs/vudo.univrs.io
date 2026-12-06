// DOL examples are imported as source text (Vite `?raw`); see
// tests/dol-examples/compile.test.mjs, which compiles every one of them.
declare module '*.dol?raw' {
  const source: string;
  export default source;
}
