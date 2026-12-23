import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type {
    RippleTiming,
    RippleVariant,
    SparkleOptions,
} from "@pureform/js-effects";

export interface ElementIds {
    readonly layer?: string | undefined;
}

export type RippleProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the ripple. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** Skip ripples, for example while the surface is disabled. */
    readonly disabled?: boolean | undefined;
    /** Whether motion is reduced, which skips ripples. */
    readonly reducedMotion?: boolean | undefined;
    /** How the ripple is drawn. @default "ink-well" */
    readonly variant?: RippleVariant | undefined;
    /** Always grow from the center, as icon buttons do. */
    readonly centered?: boolean | undefined;
    /** Classes for each ripple element, usually the preset's ripple slot class. */
    readonly rippleClass?: string | undefined;
    /** Binding-owned decoration of the imperative ink element. */
    readonly decorateElement?: ((element: HTMLElement) => void) | undefined;
    /** The ripple color. */
    readonly color?: string | undefined;
    /** Fixed timing. */
    readonly timing?: Partial<RippleTiming> | undefined;
    /** Let an ancestor surface ripple for the same press too. */
    readonly allowPropagation?: boolean | undefined;
    /** Tuning for the `ink-sparkle` variant. */
    readonly sparkle?: SparkleOptions | undefined;
    /** The surface whose presses ripple. */
    readonly getSurfaceEl?:
        | ((layer: HTMLElement) => HTMLElement | null)
        | undefined;
};

export type ResolvedRippleProps = RippleProps & {
    readonly id: string;
    readonly variant: RippleVariant;
};

export type RippleComputed = {
    readonly active: boolean;
};

export interface RippleSchema extends MachineSchema {
    readonly state: "ready";
    readonly part: "layer";
    readonly action: never;
    readonly effect: never;
    readonly props: ResolvedRippleProps;
    readonly context: Record<string, never>;
    readonly refs: Record<string, never>;
    readonly computed: RippleComputed;
    readonly event: { readonly type: "NOOP" };
    readonly host: Record<string, never>;
}

export type RippleService = Service<RippleSchema>;
export type RippleMachine = Machine<RippleSchema>;

export interface RippleApi {
    readonly id: string;
    readonly layerId: string;
    readonly active: boolean;
    readonly disabled: boolean;
    readonly reducedMotion: boolean | undefined;
    readonly variant: RippleVariant;
    readonly centered: boolean;
    readonly rippleClass: string;
    readonly color: string | undefined;
    readonly timing: Partial<RippleTiming> | undefined;
    readonly allowPropagation: boolean;
    readonly sparkle: SparkleOptions | undefined;
}
