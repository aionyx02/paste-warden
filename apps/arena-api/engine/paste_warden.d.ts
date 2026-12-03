// Types for the pinned wasm-bindgen glue next to this file (see README.md). Hand-written: the
// build emits no .d.ts. JSON in, JSON out; the shapes are in ./types.d.ts.
export function analyze(text: string, opts_json: string): string;
export function deobfuscate(text: string, locale: string): string;
export function engine_version(): string;
export default function init(options: { module_or_path: WebAssembly.Module }): Promise<unknown>;
