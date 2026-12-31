import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Machine, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type Orientation = "horizontal" | "vertical";

export interface ElementIds {
    readonly root?: string | undefined;
    readonly item?: ((value: string) => string) | undefined;
    readonly itemContent?: ((value: string) => string) | undefined;
    readonly itemTrigger?: ((value: string) => string) | undefined;
}

export interface ValueChangeDetails {
    readonly value: string[];
}

export interface FocusChangeDetails {
    readonly value: string | null;
}

export interface ItemProps {
    readonly value: string;
    readonly disabled?: boolean | undefined;
}

export interface ItemState {
    readonly expanded: boolean;
    readonly focused: boolean;
    readonly disabled: boolean;
}

export type AccordionProps = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly ids?: ElementIds | undefined;
    readonly orientation?: Orientation | undefined;
    readonly multiple?: boolean | undefined;
    readonly collapsible?: boolean | undefined;
    readonly value?: readonly string[] | undefined;
    readonly defaultValue?: readonly string[] | undefined;
    readonly disabled?: boolean | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onFocusChange?:
        | ((details: FocusChangeDetails) => void)
        | undefined;
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type ResolvedAccordionProps = {
    readonly id: string;
    readonly dir: Direction;
    readonly ids: ElementIds;
    readonly orientation: Orientation;
    readonly multiple: boolean;
    readonly collapsible: boolean;
    readonly value: string[] | undefined;
    readonly defaultValue: string[];
    readonly disabled: boolean;
    readonly onValueChange: ((details: ValueChangeDetails) => void) | undefined;
    readonly onFocusChange: ((details: FocusChangeDetails) => void) | undefined;
    readonly itemInteractionSource:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type AccordionContext = {
    value: string[];
    focusedValue: string | null;
};

export type AccordionEvent =
    | { readonly type: "TRIGGER.CLICK"; readonly value: string }
    | { readonly type: "TRIGGER.FOCUS"; readonly value: string }
    | { readonly type: "TRIGGER.BLUR" }
    | { readonly type: "VALUE.SET"; readonly value: readonly string[] };

export type AccordionState = "idle" | "focused";

export type AccordionAction =
    | "toggleItem"
    | "focusItem"
    | "blurItem"
    | "setValue";

export type AccordionGuard = "isEnabled";

export type AccordionSchema = {
    props: ResolvedAccordionProps;
    context: AccordionContext;
    computed: Record<string, never>;
    refs: Record<string, never>;
    state: AccordionState;
    event: AccordionEvent;
    action: AccordionAction;
    guard: AccordionGuard;
    effect: never;
};

export type AccordionMachine = Machine<AccordionSchema>;
export type AccordionService = Service<AccordionSchema>;

export interface AccordionApi {
    readonly value: readonly string[];
    readonly focusedValue: string | null;
    readonly focused: boolean;
    readonly multiple: boolean;
    readonly collapsible: boolean;
    readonly disabled: boolean;
    readonly orientation: Orientation;
    readonly dir: Direction;
    readonly ids: {
        readonly root: string;
        item(value: string): string;
        itemTrigger(value: string): string;
        itemContent(value: string): string;
    };
    setValue(value: readonly string[]): void;
    getItemState(props: ItemProps): ItemState;
}
