// The few globals every platform this package runs on has (browsers, React Native, Node), declared
// here so zero-DOM type checks resolve standard JS timers and WinterCG `File` without `lib.dom`.

declare function setTimeout(handler: () => void, timeout?: number): unknown;
declare function clearTimeout(id?: unknown): void;
declare function setInterval(handler: () => void, timeout?: number): unknown;
declare function clearInterval(id?: unknown): void;
declare function queueMicrotask(callback: () => void): void;

interface File {
    readonly lastModified: number;
    readonly name: string;
    readonly size: number;
    readonly type: string;
}
