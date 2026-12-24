import type { PresenceApi, PresenceService } from "./presence.types";

export function connect(service: PresenceService): PresenceApi {
    const state = service.state.get();
    const present = service.state.hasTag("present");

    return {
        present,
        state,
        skip() {
            service.send({ type: "UNMOUNT" });
        },
        unmount() {
            service.send({ type: "UNMOUNT" });
        },
    };
}
