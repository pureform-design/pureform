import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type LoadStatus = "loaded" | "error";

export interface StatusChangeDetails {
    readonly status: LoadStatus;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly image?: string | undefined;
    readonly fallback?: string | undefined;
}

export type AvatarProps = {
    readonly id?: string | undefined;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    /** Called when the image finishes loading or fails to load. */
    readonly onStatusChange?:
        | ((details: StatusChangeDetails) => void)
        | undefined;
};

export type ResolvedAvatarProps = AvatarProps & {
    readonly id: string;
};

export type AvatarEvent =
    | { readonly type: "IMG.LOADED" }
    | { readonly type: "IMG.ERROR" }
    | { readonly type: "SRC.CHANGE" }
    | { readonly type: "SRC.SET"; readonly src: string | undefined };

export type AvatarContext = {
    src: string | undefined;
};
export type AvatarRefs = Record<string, never>;
export type AvatarComputed = Record<string, never>;
export type AvatarHost = Record<string, never>;
export type AvatarPart = "root" | "image" | "fallback";

export interface AvatarSchema extends MachineSchema {
    readonly state: "loading" | "loaded" | "error";
    readonly part: AvatarPart;
    readonly props: ResolvedAvatarProps;
    readonly context: AvatarContext;
    readonly refs: AvatarRefs;
    readonly computed: AvatarComputed;
    readonly event: AvatarEvent;
    readonly host: AvatarHost;
}

export type AvatarService = Service<AvatarSchema>;
export type AvatarMachine = Machine<AvatarSchema>;

/** Platform-agnostic avatar API. */
export interface AvatarApi {
    readonly loaded: boolean;
    readonly status: "loading" | "loaded" | "error";
    readonly setLoaded: () => void;
    readonly setError: () => void;
    readonly setSrcChange: () => void;
    readonly setSrc: (src: string | undefined) => void;
}
