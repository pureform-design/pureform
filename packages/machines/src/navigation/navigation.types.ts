import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export interface ValueChangeDetails {
    readonly value: string | null;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly item?: ((value: string) => string) | undefined;
}

export type NavigationProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    /** The ids of the elements in the navigation. Useful for composition. */
    readonly ids?: ElementIds | undefined;
    /** The controlled value: the current destination's. */
    readonly value?: string | null | undefined;
    /** The value it starts with, when `value` isn't controlled. @default null */
    readonly defaultValue?: string | null | undefined;
    /** Called when the user chooses another destination. */
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    /** Disables every destination. */
    readonly disabled?: boolean | undefined;
    /** Resolves a destination's interaction source by value. */
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type ResolvedNavigationProps = NavigationProps & {
    readonly id: string;
};

export type NavigationEvent =
    | { readonly type: "ITEM.CLICK"; readonly value: string }
    | { readonly type: "VALUE.SET"; readonly value: string | null };

export type NavigationContext = {
    value: string | null;
};

export interface NavigationSchema extends MachineSchema {
    readonly state: "idle";
    readonly part: "root";
    readonly action: "setValue";
    readonly effect: never;
    readonly props: ResolvedNavigationProps;
    readonly context: NavigationContext;
    readonly refs: Record<string, never>;
    readonly computed: Record<string, never>;
    readonly event: NavigationEvent;
    readonly host: Record<string, never>;
}

export type NavigationService = Service<NavigationSchema>;
export type NavigationMachine = Machine<NavigationSchema>;

export interface ItemProps {
    /** The destination's value. */
    readonly value: string;
    /** Disables this destination only. */
    readonly disabled?: boolean | undefined;
    /** What `aria-current` says while it's the current destination: `"page"` for a link to a
     *  page, `"true"` for a destination within the page. @default "page" */
    readonly current?: "page" | "true" | undefined;
}

export interface ItemState {
    /** Whether it's the current destination. */
    readonly current: boolean;
    readonly disabled: boolean;
}

export interface NavigationApi {
    /** The current destination's value, or `null`. */
    readonly value: string | null;
    /** Whether every destination is disabled. */
    readonly disabled: boolean;
    /** Make a destination current; `onValueChange` reports it. */
    readonly setValue: (value: string | null) => void;
    /** Activate a destination by value (no-op when disabled). */
    readonly clickItem: (value: string) => void;
    readonly getItemState: (props: ItemProps) => ItemState;
}
