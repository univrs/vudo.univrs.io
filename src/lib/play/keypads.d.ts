export interface KeypadButton { label: string; code: string; usage: number }
export declare const KEYPADS: Record<string, { label: string; code: string }[][]>;
export declare function keypadFor(name: string, hid: Record<string, number>): KeypadButton[][] | null;
