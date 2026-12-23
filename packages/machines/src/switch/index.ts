export {
    createSwitchApi,
    createSwitchApi as createApi,
    createSwitchApi as connect,
} from "./switch.api";
export { machine } from "./switch.machine";
export type {
    CheckedChangeDetails,
    ElementIds,
    PressSource,
    ResolvedSwitchProps,
    SwitchAction,
    SwitchApi,
    SwitchApi as Api,
    SwitchComputed,
    SwitchContext,
    SwitchEffect,
    SwitchEvent,
    SwitchHost,
    SwitchMachine,
    SwitchPart,
    SwitchProps,
    SwitchProps as Props,
    SwitchRefs,
    SwitchSchema,
    SwitchService,
    SwitchService as Service,
} from "./switch.types";

export const anatomy = {
    keys: (): string[] => ["root", "control", "thumb", "label"],
};
