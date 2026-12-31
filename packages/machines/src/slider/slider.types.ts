import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Machine, Service as FsmService } from "@pureform/fsm-core";
import type { FormControl } from "@pureform/fsm-host";

export type SliderPart = "root";

export type SliderHost = {
    readonly formControl?: FormControl;
};

export type Orientation = "horizontal" | "vertical";
export type Origin = "start" | "center" | "end";
export type ThumbCollisionBehavior = "none" | "push" | "swap";
export type ThumbAlignment = "contain" | "center";

export interface ThumbSize {
    readonly width: number;
    readonly height: number;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
    readonly valueText?: string | undefined;
    readonly control?: string | undefined;
    readonly track?: string | undefined;
    readonly range?: string | undefined;
    readonly thumb?: ((index: number) => string) | undefined;
    readonly hiddenInput?: ((index: number) => string) | undefined;
    readonly markerGroup?: string | undefined;
    readonly marker?: ((value: number) => string) | undefined;
    readonly draggingIndicator?: ((index: number) => string) | undefined;
}

export interface ValueChangeDetails {
    readonly value: number[];
}

export interface FocusChangeDetails {
    readonly focusedIndex: number;
    readonly value: number[];
}

export interface ValueTextDetails {
    readonly value: number;
    readonly index: number;
}

export interface ThumbProps {
    readonly index: number;
    readonly name?: string | undefined;
}

export interface MarkerProps {
    readonly value: number;
}

export type SliderProps = {
    readonly id: string;
    readonly ids?: ElementIds | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly min?: number | undefined;
    readonly max?: number | undefined;
    readonly step?: number | undefined;
    readonly largeStep?: number | undefined;
    readonly minStepsBetweenThumbs?: number | undefined;
    readonly thumbCollisionBehavior?: ThumbCollisionBehavior | undefined;
    readonly thumbAlignment?: ThumbAlignment | undefined;
    readonly thumbSize?: ThumbSize | undefined;
    readonly origin?: Origin | undefined;
    readonly orientation?: Orientation | undefined;
    readonly value?: readonly number[] | undefined;
    readonly defaultValue?: readonly number[] | undefined;
    readonly disabled?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly "aria-label"?: readonly string[] | undefined;
    readonly "aria-labelledby"?: readonly string[] | undefined;
    readonly getAriaValueText?:
        | ((details: ValueTextDetails) => string)
        | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onValueChangeEnd?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onFocusChange?:
        | ((details: FocusChangeDetails) => void)
        | undefined;
    readonly interactionSource?: MutableInteractionSource | undefined;
};

export type SliderResolvedProps = {
    readonly id: string;
    readonly ids: ElementIds | undefined;
    readonly dir: "ltr" | "rtl";
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly largeStep: number;
    readonly minStepsBetweenThumbs: number;
    readonly thumbCollisionBehavior: ThumbCollisionBehavior;
    readonly thumbAlignment: ThumbAlignment;
    readonly thumbSize: ThumbSize | undefined;
    readonly origin: Origin;
    readonly orientation: Orientation;
    readonly value: readonly number[] | undefined;
    readonly defaultValue: readonly number[];
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly invalid: boolean;
    readonly name: string | undefined;
    readonly form: string | undefined;
    readonly "aria-label": readonly string[] | undefined;
    readonly "aria-labelledby": readonly string[] | undefined;
    readonly getAriaValueText:
        | ((details: ValueTextDetails) => string)
        | undefined;
    readonly onValueChange: ((details: ValueChangeDetails) => void) | undefined;
    readonly onValueChangeEnd:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onFocusChange: ((details: FocusChangeDetails) => void) | undefined;
    readonly interactionSource: MutableInteractionSource | undefined;
};

export type SliderContext = {
    value: number[];
    focusedIndex: number;
    fieldsetDisabled: boolean;
};

export type SliderState = "idle" | "focus" | "dragging";

export type SliderEvent =
    | {
          readonly type: "POINTER.DOWN";
          readonly value?: number | undefined;
          readonly index?: number | undefined;
      }
    | { readonly type: "POINTER.MOVE"; readonly value: number }
    | { readonly type: "POINTER.UP" }
    | { readonly type: "POINTER.CANCEL" }
    | { readonly type: "FOCUS"; readonly index: number }
    | { readonly type: "BLUR" }
    | {
          readonly type: "INCREMENT";
          readonly index?: number | undefined;
          readonly step?: number | undefined;
      }
    | {
          readonly type: "DECREMENT";
          readonly index?: number | undefined;
          readonly step?: number | undefined;
      }
    | { readonly type: "HOME"; readonly index?: number | undefined }
    | { readonly type: "END"; readonly index?: number | undefined }
    | { readonly type: "VALUE.SET"; readonly value: readonly number[] }
    | {
          readonly type: "THUMB_VALUE.SET";
          readonly index: number;
          readonly value: number;
      }
    | {
          readonly type: "FIELDSET.DISABLED_CHANGE";
          readonly disabled: boolean;
      }
    | { readonly type: "DISABLE" };

export type SliderAction =
    | "setPointerValue"
    | "setFocusedIndex"
    | "clearFocusedIndex"
    | "setValue"
    | "setThumbValue"
    | "increment"
    | "decrement"
    | "setToMin"
    | "setToMax"
    | "invokeOnChangeEnd"
    | "syncFieldsetDisabled";

export type SliderGuard = "isInteractive";

export type SliderComputed = {
    isDisabled: boolean;
    isInteractive: boolean;
    isHorizontal: boolean;
    isRtl: boolean;
};

export type SliderEffect = "trackFormControl";

export type SliderSchema = {
    props: SliderResolvedProps;
    context: SliderContext;
    computed: SliderComputed;
    refs: Record<string, never>;
    part: SliderPart;
    state: SliderState;
    event: SliderEvent;
    action: SliderAction;
    guard: SliderGuard;
    effect: SliderEffect;
    host: SliderHost;
};

export type SliderMachine = Machine<SliderSchema>;
export type SliderService = FsmService<SliderSchema>;

export interface SliderApi {
    readonly value: readonly number[];
    readonly dragging: boolean;
    readonly focused: boolean;
    readonly focusedIndex: number;
    readonly disabled: boolean;
    readonly interactive: boolean;
    readonly percents: readonly number[];
    readonly percentOf: (value: number) => number;
    readonly getThumbPercent: (index: number) => number;
    readonly getPercentValue: (percent: number) => number;
    readonly getThumbMin: (index: number) => number;
    readonly getThumbMax: (index: number) => number;
    readonly getThumbValue: (index: number) => number;
    readonly setValue: (value: readonly number[]) => void;
    readonly setThumbValue: (index: number, value: number) => void;
    readonly setThumbPercent: (index: number, percent: number) => void;
    readonly increment: (index?: number, step?: number) => void;
    readonly decrement: (index?: number, step?: number) => void;
    readonly focus: (index?: number) => void;
    readonly blur: () => void;
    readonly startDrag: (value?: number, index?: number) => void;
    readonly moveDrag: (value: number) => void;
    readonly endDrag: () => void;
}
