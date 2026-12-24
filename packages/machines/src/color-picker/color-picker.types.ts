import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

import type { Color, ColorChannel, ColorFormat } from "./color-picker.color";

export type { ColorChannel, ColorFormat };

export type ValueChangeDetails = {
    readonly value: Color;
    readonly valueAsString: string;
};

export type FormatChangeDetails = {
    readonly format: ColorFormat;
};

export type AreaProps = {
    readonly xChannel?: ColorChannel | undefined;
    readonly yChannel?: ColorChannel | undefined;
};

export type ChannelProps = {
    readonly channel: ColorChannel;
    readonly orientation?: "horizontal" | "vertical" | undefined;
};

export type SwatchProps = {
    readonly value: string | Color;
    readonly respectAlpha?: boolean | undefined;
};

export type SwatchTriggerProps = {
    readonly value: string | Color;
    readonly disabled?: boolean | undefined;
};

export type SwatchTriggerState = {
    readonly value: Color;
    readonly valueAsString: string;
    readonly checked: boolean;
    readonly disabled: boolean;
};

export type TransparencyGridProps = {
    readonly size?: string | undefined;
};

export type ElementIds = {
    readonly root?: string | undefined;
    readonly label?: string | undefined;
    readonly control?: string | undefined;
    readonly content?: string | undefined;
    readonly area?: string | undefined;
    readonly areaThumb?: string | undefined;
    readonly hiddenInput?: string | undefined;
};

export type ColorPickerProps = {
    readonly id: string;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly inline?: boolean | undefined;
    readonly format?: ColorFormat | undefined;
    readonly defaultFormat?: ColorFormat | undefined;
    readonly value?: Color | undefined;
    readonly defaultValue?: Color | undefined;
    readonly disabled?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onValueChangeEnd?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
    readonly onFormatChange?:
        | ((details: FormatChangeDetails) => void)
        | undefined;
};

export type ColorPickerContext = {
    value: Color;
    format: ColorFormat;
    fieldsetDisabled: boolean;
};

export type ColorPickerRefs = {
    initialValue: Color;
    pendingValue: Color | null;
    onDispose: (() => void) | null;
};

export type ColorPickerState = "idle" | "dragging";

export type ColorPickerEvent =
    | { type: "VALUE.SET"; value: string | Color; settle?: boolean | undefined }
    | {
          type: "AREA.SET";
          xChannel: ColorChannel;
          yChannel: ColorChannel;
          x: number;
          y: number;
          dragging?: boolean | undefined;
      }
    | { type: "AREA.DRAG_END" }
    | {
          type: "CHANNEL.SET";
          channel: ColorChannel;
          value: number;
          dragging?: boolean | undefined;
          settle?: boolean | undefined;
      }
    | { type: "CHANNEL.DRAG_END" }
    | { type: "FORMAT.SET"; format: ColorFormat }
    | { type: "FIELDSET.DISABLED_CHANGE"; disabled: boolean }
    | { type: "FORM.RESET" };

export interface ColorPickerSchema extends MachineSchema {
    state: ColorPickerState;
    props: ColorPickerProps;
    context: ColorPickerContext;
    refs: ColorPickerRefs;
    event: ColorPickerEvent;
    action: string;
    guard: string;
    effect: string;
}

export type ColorPickerMachine = Machine<ColorPickerSchema>;
export type ColorPickerService = Service<ColorPickerSchema>;

export interface ColorPickerApi {
    readonly value: Color;
    readonly valueAsString: string;
    readonly format: ColorFormat;
    readonly dragging: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly invalid: boolean;
    readonly dir: "ltr" | "rtl";
    readonly rootId: string;
    readonly labelId: string;
    readonly controlId: string;
    readonly contentId: string;
    readonly areaId: string;
    readonly areaThumbId: string;
    readonly hiddenInputId: string;
    readonly setValue: (value: string | Color) => void;
    readonly setFormat: (format: ColorFormat) => void;
    readonly setChannelValue: (channel: ColorChannel, value: number) => void;
    readonly getChannelValue: (channel: ColorChannel) => number;
    readonly getSwatchTriggerState: (
        props: SwatchTriggerProps,
    ) => SwatchTriggerState;
}
