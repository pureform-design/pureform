export {
    createClipboardApi,
    createClipboardApi as createApi,
    createClipboardApi as connect,
} from "./clipboard.api";
export { machine } from "./clipboard.machine";
export type {
    ClipboardAction,
    ClipboardApi,
    ClipboardApi as Api,
    ClipboardComputed,
    ClipboardContext,
    ClipboardEffect,
    ClipboardEvent,
    ClipboardHost,
    ClipboardMachine,
    ClipboardPart,
    ClipboardProps,
    ClipboardProps as Props,
    ClipboardProps as CopyMachineProps,
    ClipboardRefs,
    ClipboardSchema,
    ClipboardService,
    ClipboardService as Service,
    CopyErrorDetails,
    CopyStatusDetails,
    ElementIds,
    IndicatorProps,
    IntlTranslations,
    ResolvedClipboardProps,
} from "./clipboard.types";

export const anatomy = {
    keys: (): string[] => [
        "root",
        "control",
        "trigger",
        "indicator",
        "input",
        "label",
    ],
};
