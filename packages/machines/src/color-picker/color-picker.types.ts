import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Placement } from "@pureform/fsm-host";

import type { Color, ColorChannel, ColorFormat } from "./color-picker.color";

export type { ColorChannel, ColorFormat };

export type ExtendedColorChannel = ColorChannel | "hex" | "css";

export type ValueChangeDetails = {
    readonly value: Color;
    readonly valueAsString: string;
};

export type FormatChangeDetails = {
    readonly format: ColorFormat;
};

export type OpenChangeDetails = {
    readonly open: boolean;
};

export interface PositioningOptions {
    readonly placement?: Placement | undefined;
    readonly strategy?: "absolute" | "fixed" | undefined;
    readonly gutter?: number | undefined;
    readonly offset?:
        | { readonly mainAxis?: number; readonly crossAxis?: number }
        | undefined;
    readonly flip?: boolean | readonly Placement[] | undefined;
    readonly shift?: number | boolean | undefined;
    readonly sameWidth?: boolean | undefined;
    readonly fitViewport?: boolean | undefined;
    readonly overflowPadding?: number | undefined;
}

export interface DismissEvent {
    preventDefault(): void;
    readonly defaultPrevented: boolean;
}

export type InteractOutsideHandlers = {
    readonly onEscapeKeyDown?: ((event: DismissEvent) => void) | undefined;
    readonly onPointerDownOutside?: ((event: DismissEvent) => void) | undefined;
    readonly onFocusOutside?: ((event: DismissEvent) => void) | undefined;
    readonly onInteractOutside?: ((event: DismissEvent) => void) | undefined;
    readonly onRequestDismiss?: ((event: DismissEvent) => void) | undefined;
    readonly persistentElements?: readonly (() => Element | null)[] | undefined;
};

export type AreaProps = {
    readonly xChannel?: ColorChannel | undefined;
    readonly yChannel?: ColorChannel | undefined;
};

export type ChannelProps = {
    readonly channel: ColorChannel;
    readonly orientation?: "horizontal" | "vertical" | undefined;
};

export type ChannelInputProps = {
    readonly channel: ExtendedColorChannel;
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
    readonly trigger?: string | undefined;
    readonly positioner?: string | undefined;
    readonly content?: string | undefined;
    readonly area?: string | undefined;
    readonly areaThumb?: string | undefined;
    readonly valueText?: string | undefined;
    readonly channelSlider?: string | ((id: string) => string) | undefined;
    readonly channelSliderTrack?: string | ((id: string) => string) | undefined;
    readonly channelSliderThumb?: string | ((id: string) => string) | undefined;
    readonly channelSliderLabel?: string | ((id: string) => string) | undefined;
    readonly channelSliderValueText?:
        | string
        | ((id: string) => string)
        | undefined;
    readonly channelInput?: string | ((id: string) => string) | undefined;
    readonly formatSelect?: string | undefined;
    readonly formatTrigger?: string | undefined;
    readonly hiddenInput?: string | undefined;
};

export type ColorPickerProps = InteractOutsideHandlers & {
    readonly id: string;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    readonly name?: string | undefined;
    readonly form?: string | undefined;
    readonly inline?: boolean | undefined;
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?: ((details: OpenChangeDetails) => void) | undefined;
    readonly closeOnSelect?: boolean | undefined;
    readonly openAutoFocus?: boolean | undefined;
    readonly initialFocusEl?: (() => unknown) | undefined;
    readonly positioning?: PositioningOptions | undefined;
    readonly closeOnEscape?: boolean | undefined;
    readonly closeOnInteractOutside?: boolean | undefined;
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
    currentPlacement: Placement;
};

export type ColorPickerRefs = {
    initialValue: Color;
    pendingValue: Color | null;
    onDispose: (() => void) | null;
};

export type ColorPickerState = "closed" | "open" | "dragging";

export type ColorPickerEvent =
    | { type: "OPEN" }
    | { type: "CLOSE" }
    | { type: "TOGGLE" }
    | { type: "CONTROLLED.OPEN" }
    | { type: "CONTROLLED.CLOSE" }
    | { type: "POSITIONING.SET"; placement: Placement }
    | { type: "VALUE.SET"; value: string | Color; settle?: boolean | undefined }
    | { type: "SWATCH.SELECT"; value: string | Color }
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
    tag: "open";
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
    readonly open: boolean;
    readonly inline: boolean;
    readonly currentPlacement: Placement;
    readonly value: Color;
    readonly valueAsString: string;
    readonly format: ColorFormat;
    readonly alpha: number;
    readonly dragging: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly invalid: boolean;
    readonly dir: "ltr" | "rtl";
    readonly rootId: string;
    readonly labelId: string;
    readonly controlId: string;
    readonly triggerId: string;
    readonly positionerId: string;
    readonly contentId: string;
    readonly areaId: string;
    readonly areaThumbId: string;
    readonly valueTextId: string;
    readonly formatSelectId: string;
    readonly formatTriggerId: string;
    readonly hiddenInputId: string;
    readonly getChannelSliderId: (channel: ColorChannel) => string;
    readonly getChannelSliderTrackId: (channel: ColorChannel) => string;
    readonly getChannelSliderThumbId: (channel: ColorChannel) => string;
    readonly getChannelSliderLabelId: (channel: ColorChannel) => string;
    readonly getChannelSliderValueTextId: (channel: ColorChannel) => string;
    readonly getChannelInputId: (channel: ExtendedColorChannel) => string;
    readonly setOpen: (open: boolean) => void;
    readonly reposition: (options?: Partial<PositioningOptions>) => void;
    readonly setValue: (value: string | Color) => void;
    readonly setFormat: (format: ColorFormat) => void;
    readonly setAlpha: (alpha: number) => void;
    readonly setChannelValue: (channel: ColorChannel, value: number) => void;
    readonly getChannelValue: (channel: ColorChannel) => number;
    readonly getChannelValueText: (
        channel: ColorChannel,
        locale?: string,
    ) => string;
    readonly getSwatchTriggerState: (
        props: SwatchTriggerProps,
    ) => SwatchTriggerState;
}
