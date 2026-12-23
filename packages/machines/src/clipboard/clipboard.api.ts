import type { Service } from "@pureform/fsm-core";

import type { ClipboardApi, ClipboardSchema } from "./clipboard.types";

/** Creates the platform-agnostic state and action API for a running clipboard service. */
export function createClipboardApi(
    service: Service<ClipboardSchema>,
): ClipboardApi {
    return {
        copied: service.state.get() === "copied",
        value: service.context.get("value"),

        setValue(value: string) {
            service.send({ type: "VALUE.SET", value });
        },

        copy() {
            service.send({ type: "COPY" });
        },
    };
}
