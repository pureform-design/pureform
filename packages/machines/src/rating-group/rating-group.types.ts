import type { Machine, Service } from "@pureform/fsm-core";
import type { FormControl } from "@pureform/fsm-host";

export type Direction = "ltr" | "rtl";
export type RatingGroupPart = "root" | "label" | "control" | "hiddenInput";
export type RatingGroupHost = {
    readonly formControl?: FormControl;
};

export interface ElementIds {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
    readonly control?: string | undefined;
    readonly hiddenInput?: string | undefined;
    readonly item?: ((id: string) => string) | undefined;
}

export interface IntlTranslations {
    readonly ratingValueText?: ((index: number) => string) | undefined;
}

export interface ResolvedIntlTranslations {
    readonly ratingValueText: (index: number) => string;
}

export interface ValueChangeDetails {
    readonly value: number;
}

export interface HoverChangeDetails {
    readonly hoveredValue: number;
}

export interface ItemProps {
    readonly index: number;
}

export interface ItemState {
    readonly highlighted: boolean;
    readonly half: boolean;
    readonly checked: boolean;
    readonly hovered: boolean;
}

export type RatingGroupProps = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly ids?: ElementIds | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly count?: number | undefined;
    readonly value?: number | undefined;
    readonly defaultValue?: number | undefined;
    readonly allowHalf?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly autoFocus?: boolean | undefined;
    readonly translations?: IntlTranslations | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onHoverChange?:
        | ((details: HoverChangeDetails) => void)
        | undefined;
};

export type ResolvedRatingGroupProps = {
    readonly id: string;
    readonly dir: Direction;
    readonly ids: ElementIds;
    readonly name: string | undefined;
    readonly form: string | undefined;
    readonly count: number;
    readonly value: number | undefined;
    readonly defaultValue: number;
    readonly allowHalf: boolean;
    readonly readOnly: boolean;
    readonly disabled: boolean;
    readonly invalid: boolean;
    readonly required: boolean;
    readonly autoFocus: boolean;
    readonly translations: IntlTranslations | undefined;
    readonly onValueChange: ((details: ValueChangeDetails) => void) | undefined;
    readonly onHoverChange: ((details: HoverChangeDetails) => void) | undefined;
};

export type RatingGroupContext = {
    value: number;
    hoveredValue: number;
    fieldsetDisabled: boolean;
};

export type RatingGroupComputed = {
    isDisabled: boolean;
    isInteractive: boolean;
    isHovering: boolean;
};

export type RatingGroupEvent =
    | { readonly type: "VALUE.SET"; readonly value: number }
    | { readonly type: "VALUE.CLEAR" }
    | {
          readonly type: "ITEM.CLICK";
          readonly index: number;
          readonly half?: boolean | undefined;
      }
    | {
          readonly type: "ITEM.POINTER_OVER";
          readonly index: number;
          readonly half?: boolean | undefined;
      }
    | { readonly type: "GROUP.POINTER_LEAVE" }
    | { readonly type: "ITEM.ARROW_PREV" }
    | { readonly type: "ITEM.ARROW_NEXT" }
    | { readonly type: "ITEM.HOME" }
    | { readonly type: "ITEM.END" }
    | { readonly type: "ITEM.SPACE"; readonly index: number }
    | {
          readonly type: "FIELDSET.DISABLED_CHANGE";
          readonly disabled: boolean;
      }
    | { readonly type: "FORM.RESET" };

export type RatingGroupState = "idle";

export type RatingGroupAction =
    | "setValue"
    | "clearValue"
    | "resetValue"
    | "clickItem"
    | "hoverItem"
    | "clearHover"
    | "stepPrev"
    | "stepNext"
    | "setHome"
    | "setEnd"
    | "setFromSpace"
    | "roundValue"
    | "syncFieldsetDisabled";

export type RatingGroupGuard = "isInteractive";
export type RatingGroupEffect = "trackFormControl";

export type RatingGroupSchema = {
    props: ResolvedRatingGroupProps;
    context: RatingGroupContext;
    computed: RatingGroupComputed;
    refs: Record<string, never>;
    part: RatingGroupPart;
    state: RatingGroupState;
    event: RatingGroupEvent;
    action: RatingGroupAction;
    guard: RatingGroupGuard;
    effect: RatingGroupEffect;
    host: RatingGroupHost;
};

export type RatingGroupMachine = Machine<RatingGroupSchema>;
export type RatingGroupService = Service<RatingGroupSchema>;

export interface RatingGroupApi {
    readonly value: number;
    readonly hoveredValue: number;
    readonly count: number;
    readonly items: readonly number[];
    readonly allowHalf: boolean;
    readonly hovering: boolean;
    readonly disabled: boolean;
    readonly invalid: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly interactive: boolean;
    readonly dir: Direction;
    readonly name: string | undefined;
    readonly form: string | undefined;
    readonly translations: ResolvedIntlTranslations;
    readonly ids: {
        readonly root: string;
        readonly label: string;
        readonly control: string;
        readonly hiddenInput: string;
        item(id: string): string;
    };
    setValue(value: number): void;
    clearValue(): void;
    getItemState(props: ItemProps): ItemState;
}
