import type { Service } from "@pureform/fsm-core";

import type { AvatarApi, AvatarSchema } from "./avatar.types";

/** Creates the platform-agnostic state and action API for a running avatar service. */
export function createAvatarApi(service: Service<AvatarSchema>): AvatarApi {
    const status = service.state.get();
    return {
        loaded: status === "loaded",
        status,

        setLoaded() {
            service.send({ type: "IMG.LOADED" });
        },

        setError() {
            service.send({ type: "IMG.ERROR" });
        },

        setSrcChange() {
            service.send({ type: "SRC.CHANGE" });
        },

        setSrc(src: string | undefined) {
            service.send({ type: "SRC.SET", src });
        },
    };
}
