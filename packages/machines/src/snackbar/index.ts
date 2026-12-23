// Material's snackbar: platform-agnostic state machine on @pureform/fsm-core.
export { createApi } from "./snackbar.api";
export { machine } from "./snackbar.machine";
export type {
    ElementIds,
    OpenChangeDetails,
    OpenChangeReason,
    ResolvedSnackbarProps,
    SnackbarApi as Api,
    SnackbarContext as Context,
    SnackbarEvent as Event,
    SnackbarHost as Host,
    SnackbarMachine as Machine,
    SnackbarProps as Props,
    SnackbarSchema as Schema,
    SnackbarService as Service,
} from "./snackbar.types";
export { createQueue } from "./snackbar.queue";
export type { Queue, QueueItem, QueueOptions } from "./snackbar.queue";
