export interface ScrollToIndexDetails {
    readonly index: number;
    readonly immediate?: boolean | undefined;
    readonly getElement?: (() => unknown) | undefined;
}

export type ScrollToIndexFn = (details: ScrollToIndexDetails) => void;
