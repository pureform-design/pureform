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

/** Semantic part name or platform view/element reference (no DOM types). */
export type PartTarget<P extends string = string> = P | (object & {});

export interface FocusOptions {
    readonly preventScroll?: boolean | undefined;
}

export interface Focus<P extends string = string> {
    focus(partOrTarget: PartTarget<P>, options?: FocusOptions): void;
    blur(partOrTarget: PartTarget<P>): void;
    isFocusWithin(partOrTarget: PartTarget<P>): boolean;
    trap?(
        partOrTarget: PartTarget<P>,
        options?: {
            readonly initialFocus?: PartTarget<P> | undefined;
            readonly returnFocus?: boolean | undefined;
        },
    ): VoidFn;
}

export interface DismissLayerOptions<P extends string = string> {
    readonly part?: P | undefined;
    readonly modal?: boolean | undefined;
    readonly closeOnEscape?: boolean | undefined;
    readonly closeOnInteractOutside?: boolean | undefined;
    readonly onEscape?: VoidFn | undefined;
    readonly onInteractOutside?: VoidFn | undefined;
    readonly onDismiss?: VoidFn | undefined;
    readonly excludeParts?: readonly P[] | undefined;
}

export interface DismissLayer<P extends string = string> {
    register(options: DismissLayerOptions<P>): VoidFn;
}

export interface Timer {
    setTimeout(callback: VoidFn, delayMs: number): VoidFn;
    setInterval?(callback: VoidFn, intervalMs: number): VoidFn;
    requestFrame?(callback: VoidFn): VoidFn;
    now(): number;
}

export interface Measure<P extends string = string> {
    measure(partOrTarget: PartTarget<P>): Rect | null;
    observeResize?(
        partOrTarget: PartTarget<P>,
        callback: (rect: Rect) => void,
    ): VoidFn;
}

export interface PositionOptions<P extends string = string> {
    readonly anchorPart: P;
    readonly floatingPart: P;
    readonly placement?: Placement | undefined;
    readonly strategy?: "fixed" | "absolute" | undefined;
    readonly offset?: number | undefined;
    readonly flip?: boolean | undefined;
    readonly shift?: boolean | undefined;
    readonly sameWidth?: boolean | undefined;
    readonly fitViewport?: boolean | undefined;
    readonly overflowPadding?: number | undefined;
    readonly onUpdate?: ((result: PositionResult) => void) | undefined;
}

export interface PositionResult {
    readonly x: number;
    readonly y: number;
    readonly placement: Placement;
    readonly anchorWidth?: number | undefined;
    readonly anchorHeight?: number | undefined;
    readonly availableWidth?: number | undefined;
    readonly availableHeight?: number | undefined;
}

export interface Position<P extends string = string> {
    track(options: PositionOptions<P>): VoidFn;
}

export interface PointerCapture<P extends string = string> {
    capture(partOrTarget: PartTarget<P>, pointerId: number): VoidFn;
    /** Tracks global pointerup / pointercancel anywhere in the target's window (for pressables). */
    trackGlobalRelease?(
        onRelease: VoidFn,
        onCancel: VoidFn,
        target?: unknown,
    ): VoidFn;
}

export interface FormControlOptions<P extends string = string> {
    readonly part: P;
    readonly onReset?: VoidFn | undefined;
    readonly onFieldsetDisabledChange?:
        | ((disabled: boolean) => void)
        | undefined;
}

export interface FormControl<P extends string = string> {
    track(options: FormControlOptions<P>): VoidFn;
    isFieldsetDisabled?(partOrTarget: PartTarget<P>): boolean;
}

export interface Clipboard {
    writeText(text: string): Promise<void>;
    readText?(): Promise<string>;
}

export interface Presence<P extends string = string> {
    waitForExit(partOrTarget: PartTarget<P>, onExitComplete: VoidFn): VoidFn;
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
