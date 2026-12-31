import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import type { Machine, Service } from "@pureform/fsm-core";

export type Direction = "ltr" | "rtl";
export type Orientation = "horizontal" | "vertical";

export interface ElementIds {
    readonly root?: string | undefined;
    readonly list?: string | undefined;
    readonly triggerId?: ((index: number) => string) | undefined;
    readonly contentId?: ((index: number) => string) | undefined;
}

export interface StepChangeDetails {
    readonly step: number;
}

export interface StepInvalidDetails {
    readonly step: number;
    readonly action: "next" | "set";
    readonly targetStep?: number | undefined;
}

export interface ItemProps {
    readonly index: number;
}

export interface TriggerProps {
    readonly index: number;
    readonly invalid?: boolean | undefined;
    readonly disabled?: boolean | undefined;
}

export interface ItemState {
    readonly index: number;
    readonly first: boolean;
    readonly last: boolean;
    readonly current: boolean;
    readonly completed: boolean;
    readonly incomplete: boolean;
    readonly skippable: boolean;
    readonly isValid: boolean;
    readonly triggerId: string;
    readonly contentId: string;
}

export type StepperProps = {
    readonly id: string;
    readonly dir?: Direction | undefined;
    readonly ids?: ElementIds | undefined;
    readonly count?: number | undefined;
    readonly step?: number | undefined;
    readonly defaultStep?: number | undefined;
    readonly linear?: boolean | undefined;
    readonly orientation?: Orientation | undefined;
    readonly isStepValid?: ((step: number) => boolean) | undefined;
    readonly isStepSkippable?: ((step: number) => boolean) | undefined;
    readonly onStepChange?: ((details: StepChangeDetails) => void) | undefined;
    readonly onStepComplete?: (() => void) | undefined;
    readonly onStepInvalid?:
        | ((details: StepInvalidDetails) => void)
        | undefined;
    readonly itemInteractionSource?:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type ResolvedStepperProps = {
    readonly id: string;
    readonly dir: Direction;
    readonly ids: ElementIds;
    readonly count: number;
    readonly step: number | undefined;
    readonly defaultStep: number;
    readonly linear: boolean;
    readonly orientation: Orientation;
    readonly isStepValid: ((step: number) => boolean) | undefined;
    readonly isStepSkippable: ((step: number) => boolean) | undefined;
    readonly onStepChange: ((details: StepChangeDetails) => void) | undefined;
    readonly onStepComplete: (() => void) | undefined;
    readonly onStepInvalid: ((details: StepInvalidDetails) => void) | undefined;
    readonly itemInteractionSource:
        | ((value: string) => MutableInteractionSource | undefined)
        | undefined;
};

export type StepperContext = {
    step: number;
};

export type StepperComputed = {
    percent: number;
    hasNextStep: boolean;
    hasPrevStep: boolean;
    isCompleted: boolean;
};

export type StepperEvent =
    | { readonly type: "STEP.SET"; readonly value: number }
    | { readonly type: "STEP.NEXT" }
    | { readonly type: "STEP.PREV" }
    | { readonly type: "STEP.RESET" };

export type StepperState = "idle";

export type StepperAction =
    | "setStep"
    | "goToNextStep"
    | "goToPrevStep"
    | "resetStep";

export type StepperSchema = {
    props: ResolvedStepperProps;
    context: StepperContext;
    computed: StepperComputed;
    refs: Record<string, never>;
    state: StepperState;
    event: StepperEvent;
    action: StepperAction;
    guard: never;
    effect: never;
};

export type StepperMachine = Machine<StepperSchema>;
export type StepperService = Service<StepperSchema>;

export interface StepperApi {
    readonly value: number;
    readonly count: number;
    readonly percent: number;
    readonly hasNextStep: boolean;
    readonly hasPrevStep: boolean;
    readonly isCompleted: boolean;
    readonly linear: boolean;
    readonly orientation: Orientation;
    readonly dir: Direction;
    readonly ids: {
        readonly root: string;
        readonly list: string;
        trigger(index: number): string;
        content(index: number): string;
    };
    setStep(step: number): void;
    goToNextStep(): void;
    goToPrevStep(): void;
    resetStep(): void;
    isStepValid(index: number): boolean;
    isStepSkippable(index: number): boolean;
    getItemState(props: ItemProps): ItemState;
}
