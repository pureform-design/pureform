// Platform-neutral effect host contracts and ref-based part registry.
// Zero DOM or framework types.

import type { VoidFn } from "@pureform/fsm-core";

export interface Rect {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

export type Placement =
    | "top"
    | "top-start"
    | "top-end"
    | "bottom"
    | "bottom-start"
    | "bottom-end"
    | "left"
    | "left-start"
    | "left-end"
    | "right"
    | "right-start"
    | "right-end";

export interface FocusOptions {
    readonly preventScroll?: boolean | undefined;
}

export interface Focus {
    focus(partOrTarget: string | unknown, options?: FocusOptions): void;
    blur(partOrTarget: string | unknown): void;
    isFocusWithin(partOrTarget: string | unknown): boolean;
    trap?(
        partOrTarget: string | unknown,
        options?: {
            readonly initialFocus?: string | unknown;
            readonly returnFocus?: boolean;
        },
    ): VoidFn;
}

export interface DismissLayerOptions {
    readonly part?: string | undefined;
    readonly modal?: boolean | undefined;
    readonly closeOnEscape?: boolean | undefined;
    readonly closeOnInteractOutside?: boolean | undefined;
    readonly onEscape?: VoidFn | undefined;
    readonly onInteractOutside?: VoidFn | undefined;
    readonly onDismiss?: VoidFn | undefined;
    readonly excludeParts?: readonly string[] | undefined;
}

export interface DismissLayer {
    register(options: DismissLayerOptions): VoidFn;
}

export interface Timer {
    setTimeout(callback: VoidFn, delayMs: number): VoidFn;
    setInterval?(callback: VoidFn, intervalMs: number): VoidFn;
    requestFrame?(callback: VoidFn): VoidFn;
    now(): number;
}

export interface Measure {
    measure(partOrTarget: string | unknown): Rect | null;
    observeResize?(
        partOrTarget: string | unknown,
        callback: (rect: Rect) => void,
    ): VoidFn;
}

export interface PositionOptions {
    readonly anchorPart: string;
    readonly floatingPart: string;
    readonly placement?: Placement | undefined;
    readonly offset?: number | undefined;
    readonly flip?: boolean | undefined;
    readonly shift?: boolean | undefined;
    readonly sameWidth?: boolean | undefined;
    readonly onUpdate?: ((result: PositionResult) => void) | undefined;
}

export interface PositionResult {
    readonly x: number;
    readonly y: number;
    readonly placement: Placement;
    readonly anchorWidth?: number | undefined;
    readonly anchorHeight?: number | undefined;
}

export interface Position {
    track(options: PositionOptions): VoidFn;
}

export interface PointerCapture {
    capture(partOrTarget: string | unknown, pointerId: number): VoidFn;
    /** Tracks global pointerup / pointercancel anywhere in the window (for pressables). */
    trackGlobalRelease?(onRelease: VoidFn, onCancel: VoidFn): VoidFn;
}

export interface FormControlOptions {
    readonly part: string;
    readonly onReset?: VoidFn | undefined;
    readonly onFieldsetDisabledChange?:
        | ((disabled: boolean) => void)
        | undefined;
}

export interface FormControl {
    track(options: FormControlOptions): VoidFn;
    isFieldsetDisabled?(partOrTarget: string | unknown): boolean;
}

export interface Clipboard {
    writeText(text: string): Promise<void>;
    readText?(): Promise<string>;
}

export interface Presence {
    waitForExit(partOrTarget: string | unknown, onExitComplete: VoidFn): VoidFn;
}

export interface LiveAnnounce {
    announce(message: string, politeness?: "polite" | "assertive"): void;
}

export interface ScrollLock {
    lock(): VoidFn;
}

export interface FsmHost {
    readonly focus?: Focus | undefined;
    readonly dismissLayer?: DismissLayer | undefined;
    readonly timer?: Timer | undefined;
    readonly measure?: Measure | undefined;
    readonly position?: Position | undefined;
    readonly pointerCapture?: PointerCapture | undefined;
    readonly formControl?: FormControl | undefined;
    readonly clipboard?: Clipboard | undefined;
    readonly presence?: Presence | undefined;
    readonly liveAnnounce?: LiveAnnounce | undefined;
    readonly scrollLock?: ScrollLock | undefined;
    readonly [key: string]: unknown;
}
