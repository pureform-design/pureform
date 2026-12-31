import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type Orientation = "horizontal" | "vertical";
export type ProgressState = "indeterminate" | "loading" | "complete";

export interface ProgressElementIds {
    readonly root?: string | undefined;
    readonly track?: string | undefined;
    readonly label?: string | undefined;
    readonly valueText?: string | undefined;
    readonly circle?: string | undefined;
}

export interface ProgressValueTranslationDetails {
    readonly value: number | null;
    readonly min: number;
    readonly max: number;
    readonly percent: number | null;
}

export interface ProgressTranslations {
    readonly value?:
        | ((details: ProgressValueTranslationDetails) => string)
        | undefined;
}

export interface ValueChangeDetails {
    readonly value: number | null;
}

export type ProgressProps = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly ids?: ProgressElementIds | undefined;
    readonly value?: number | null | undefined;
    readonly defaultValue?: number | null | undefined;
    readonly min?: number | undefined;
    readonly max?: number | undefined;
    readonly orientation?: Orientation | undefined;
    readonly locale?: string | undefined;
    readonly formatOptions?: Intl.NumberFormatOptions | undefined;
    readonly translations?: ProgressTranslations | undefined;
    readonly onValueChange?:
        | ((details: ValueChangeDetails) => void)
        | undefined;
};

export type ResolvedProgressProps = {
    readonly id: string;
    readonly dir: Direction;
    readonly ids: ProgressElementIds;
    readonly value: number | null | undefined;
    readonly defaultValue: number | null;
    readonly min: number;
    readonly max: number;
    readonly orientation: Orientation;
    readonly locale: string;
    readonly formatOptions: Intl.NumberFormatOptions;
    readonly translations: ProgressTranslations | undefined;
    readonly onValueChange: ((details: ValueChangeDetails) => void) | undefined;
};

export type ProgressContext = {
    value: number | null;
};

export type ProgressComputed = {
    readonly isIndeterminate: boolean;
    readonly isComplete: boolean;
    readonly percent: number | null;
    readonly percentAsString: string;
    readonly state: ProgressState;
};

export type ProgressMachineState = "idle";

export type ProgressEvent =
    | { readonly type: "VALUE.SET"; readonly value: number | null }
    | { readonly type: "VALUE.SET_MIN" }
    | { readonly type: "VALUE.SET_MAX" };

export interface ProgressSchema extends MachineSchema {
    readonly props: ResolvedProgressProps;
    readonly state: ProgressMachineState;
    readonly context: ProgressContext;
    readonly computed: ProgressComputed;
    readonly event: ProgressEvent;
    readonly action: string;
    readonly guard: never;
    readonly effect: never;
}

export type ProgressMachine = Machine<ProgressSchema>;
export type ProgressService = Service<ProgressSchema>;

export interface ProgressApi {
    readonly value: number | null;
    readonly min: number;
    readonly max: number;
    readonly percent: number | null;
    readonly percentAsString: string;
    readonly valueText: string;
    readonly isIndeterminate: boolean;
    readonly isComplete: boolean;
    readonly state: ProgressState;
    readonly orientation: Orientation;
    readonly dir: Direction;
    readonly ids: {
        readonly root: string;
        readonly track: string;
        readonly label: string;
        readonly valueText: string;
        readonly circle: string;
    };
    setValue(value: number | null): void;
    setToMin(): void;
    setToMax(): void;
}
