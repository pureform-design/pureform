// Pure, platform-agnostic avatar image-loading machine on @pureform/fsm-core.

export {
    createAvatarApi,
    createAvatarApi as createApi,
    createAvatarApi as connect,
} from "./avatar.api";
export { anatomy } from "./avatar.anatomy";
export { machine } from "./avatar.machine";
export type {
    AvatarApi,
    AvatarApi as Api,
    AvatarComputed,
    AvatarContext,
    AvatarEvent,
    AvatarHost,
    AvatarMachine,
    AvatarPart,
    AvatarProps,
    AvatarProps as Props,
    AvatarRefs,
    AvatarSchema,
    AvatarService,
    AvatarService as Service,
    ElementIds,
    LoadStatus,
    ResolvedAvatarProps,
    StatusChangeDetails,
} from "./avatar.types";
