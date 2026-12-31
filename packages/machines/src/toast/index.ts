// Pure, platform-agnostic toast store, group machine, and item machine on @pureform/fsm-core.
// Zero DOM globals, zero Zag imports.

import { createToastGroupApi } from "./toast.api";
import { groupMachine } from "./toast.machine";

export { anatomy } from "./toast.anatomy";
export {
    createToastApi,
    createToastApi as createApi,
    createToastApi as connect,
    createToastGroupApi,
} from "./toast.api";
export { groupMachine, machine } from "./toast.machine";
export { createStore } from "./toast.store";
export type {
    ResolvedToastGroupProps,
    ResolvedToastItemProps,
    ToastAction,
    ToastGroupApi,
    ToastGroupComputed,
    ToastGroupContext,
    ToastGroupEvent,
    ToastGroupMachine,
    ToastGroupProps,
    ToastGroupSchema,
    ToastGroupService,
    ToastGroupService as GroupService,
    ToastGroupState,
    ToastItemApi,
    ToastItemApi as Api,
    ToastItemComputed,
    ToastItemContext,
    ToastItemEvent,
    ToastItemMachine,
    ToastItemMachine as Machine,
    ToastItemProps,
    ToastItemSchema,
    ToastItemSchema as Schema,
    ToastItemService,
    ToastItemService as Service,
    ToastItemState,
    ToastOptions,
    ToastOptions as Options,
    ToastPlacement,
    ToastPriority,
    ToastPromiseOptions,
    ToastRecord,
    ToastRecord as Props,
    ToastStatus,
    ToastStatusChangeDetails,
    ToastStore,
    ToastStore as Store,
    ToastStoreProps,
    ToastType,
} from "./toast.types";

/** Namespace for the toast group machine and its API, matching `@zag-js/toast`'s `toast.group`. */
export const group = {
    machine: groupMachine,
    createApi: createToastGroupApi,
    connect: createToastGroupApi,
} as const;
