import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Machine, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type ActivationMode = "automatic" | "manual";
export type Orientation = "horizontal" | "vertical";

export interface ElementIds {
    readonly root?: string | undefined;
    readonly list?: string | undefined;
    readonly indicator?: string | undefined;
    readonly trigger?: ((value: string) => string) | undefined;
    readonly content?: ((value: string) => string) | undefined;
}

export interface ValueChangeDetails {
    readonly value: string | null;
}

export interface FocusChangeDetails {
    readonly focusedValue: string | null;
}

export interface IntlTranslations {
    readonly listLabel?: string | undefined;
}

export interface NavigateDetails {
    readonly value: string;
    readonly node: HTMLElement;
    readonly href: string;
}

export interface IndicatorRect {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

export interface TriggerProps {
    readonly value: string;
    readonly disabled?: boolean | undefined;
}

export interface ContentProps {
    readonly value: string;
}

export interface TriggerState {
    readonly selected: boolean;
    readonly focused: boolean;
    readonly disabled: boolean;
}

export type TabsProps = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly ids?: ElementIds | undefined;
    readonly orientation?: Orientation | undefined;
    readonly activationMode?: ActivationMode | undefined;
    readonly value?: string | null | undefined;
    readonly defaultValue?: string | null | undefined;
    readonly loopFocus?: boolean | undefined;
    readonly deselectable?: boolean | undefined;
    readonly composite?: boolean | undefined;
    readonly translations?: IntlTranslations | undefined;
    readonly navigate?: ((details: NavigateDetails) => void) | undefined;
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

export type ResolvedTabsProps = {
    readonly id: string;
    readonly dir: Direction;
    readonly ids: ElementIds;
    readonly orientation: Orientation;
    readonly activationMode: ActivationMode;
    readonly value: string | null | undefined;
    readonly defaultValue: string | null;
    readonly loopFocus: boolean;
    readonly deselectable: boolean;
    readonly composite: boolean;
    readonly translations: IntlTranslations | undefined;
    readonly navigate: ((details: NavigateDetails) => void) | undefined;
    readonly onValueChange: ((details: ValueChangeDetails) => void) | undefined;
    readonly onFocusChange: ((details: FocusChangeDetails) => void) | undefined;
    readonly itemInteractionSource:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type TabsContext = {
    value: string | null;
    focusedValue: string | null;
};

export type TabsEvent =
    | { readonly type: "TAB.CLICK"; readonly value: string }
    | { readonly type: "TAB.FOCUS"; readonly value: string }
    | { readonly type: "TAB.BLUR" }
    | { readonly type: "VALUE.SET"; readonly value: string | null }
    | { readonly type: "VALUE.CLEAR" }
    | { readonly type: "FOCUS.SET"; readonly value: string | null };

export type TabsState = "idle" | "focused";

export type TabsAction =
    | "clickTab"
    | "focusTab"
    | "blurTab"
    | "setValue"
    | "clearValue"
    | "setFocusedValue";

export type TabsSchema = {
    props: ResolvedTabsProps;
    context: TabsContext;
    computed: Record<string, never>;
    refs: Record<string, never>;
    state: TabsState;
    event: TabsEvent;
    action: TabsAction;
    guard: never;
    effect: never;
};

export type TabsMachine = Machine<TabsSchema>;
export type TabsService = Service<TabsSchema>;

export interface TabsApi {
    readonly value: string | null;
    readonly focusedValue: string | null;
    readonly focused: boolean;
    readonly orientation: Orientation;
    readonly activationMode: ActivationMode;
    readonly loopFocus: boolean;
    readonly deselectable: boolean;
    readonly composite: boolean;
    readonly dir: Direction;
    readonly ids: {
        readonly root: string;
        readonly list: string;
        readonly indicator: string;
        trigger(value: string): string;
        content(value: string): string;
    };
    focus(): void;
    selectNext(fromValue?: string): void;
    selectPrev(fromValue?: string): void;
    syncTabIndex(): void;
    setValue(value: string | null): void;
    clearValue(): void;
    getTriggerState(props: TriggerProps): TriggerState;
}
