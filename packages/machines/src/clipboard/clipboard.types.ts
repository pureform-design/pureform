import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";
import type { Timer } from "@pureform/fsm-host";

export interface CopyStatusDetails {
    readonly copied: boolean;
}

export interface CopyErrorDetails {
    readonly value: string;
    readonly error: Error;
}

export interface IntlTranslations {
    readonly triggerLabel?: ((copied: boolean) => string) | undefined;
}

export interface ElementIds {
    readonly root?: string | undefined;
    readonly trigger?: string | undefined;
    readonly input?: string | undefined;
    readonly label?: string | undefined;
}

export interface IndicatorProps {
    readonly copied: boolean;
}

export type ClipboardProps = {
    readonly id?: string | undefined;
    readonly ids?: ElementIds | undefined;
    /** The text to copy (controlled). */
    readonly value?: string | undefined;
    /** Initial text to copy when uncontrolled. @default "" */
    readonly defaultValue?: string | undefined;
    /** Called when `value` changes. */
    readonly onValueChange?: ((details: { value: string }) => void) | undefined;
    /** How long `copied` stays true, in ms. @default 3000 */
    readonly timeout?: number | undefined;
    /** Called when the copied status changes. */
    readonly onStatusChange?:
        | ((details: CopyStatusDetails) => void)
        | undefined;
    /** Called when copying fails. */
    readonly onCopyError?: ((details: CopyErrorDetails) => void) | undefined;
    /** Platform copy writer. When provided, `COPY` invokes it and transitions on success/failure. */
    readonly copy?: ((value: string) => void | Promise<void>) | undefined;
    /** Localized labels. */
    readonly translations?: IntlTranslations | undefined;
};

export type ResolvedClipboardProps = ClipboardProps & {
    readonly id: string;
    readonly defaultValue: string;
    readonly timeout: number;
};

export type ClipboardEvent =
    | { readonly type: "COPY" }
    | { readonly type: "COPY.WRITTEN" }
    | {
          readonly type: "COPY.FAILED";
          readonly value: string;
          readonly error: Error;
      }
    | { readonly type: "VALUE.SET"; readonly value: string }
    | { readonly type: "TIMEOUT" };

export type ClipboardContext = {
    value: string;
};

export type ClipboardRefs = {
    active: boolean;
    copyGeneration: number;
};

export type ClipboardComputed = Record<string, never>;

export type ClipboardHost = {
    readonly timer?: Timer;
};

export type ClipboardPart =
    | "root"
    | "control"
    | "trigger"
    | "indicator"
    | "input"
    | "label";

export type ClipboardAction =
    | "performCopy"
    | "notifyCopied"
    | "notifyIdle"
    | "notifyError";

export type ClipboardEffect = "trackLifecycle" | "trackTimeout";

export interface ClipboardSchema extends MachineSchema {
    readonly state: "idle" | "copied";
    readonly part: ClipboardPart;
    readonly action: ClipboardAction;
    readonly effect: ClipboardEffect;
    readonly props: ResolvedClipboardProps;
    readonly context: ClipboardContext;
    readonly refs: ClipboardRefs;
    readonly computed: ClipboardComputed;
    readonly event: ClipboardEvent;
    readonly host: ClipboardHost;
}

export type ClipboardService = Service<ClipboardSchema>;
export type ClipboardMachine = Machine<ClipboardSchema>;

/** Platform-agnostic clipboard API. */
export interface ClipboardApi {
    readonly copied: boolean;
    readonly value: string;
    readonly setValue: (value: string) => void;
    readonly copy: () => void;
}
