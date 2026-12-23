import type {
    OpenChangeReason,
    SnackbarApi,
    SnackbarService,
} from "./snackbar.types";

export function createApi(service: SnackbarService): SnackbarApi {
    const open = service.state.hasTag("open");
    const paused = service.state.matches("paused");

    return {
        open,
        paused,
        setOpen(next) {
            service.send(
                next
                    ? { type: "OPEN", reason: "open" }
                    : { type: "CLOSE", reason: "close" },
            );
        },
        close(reason: OpenChangeReason) {
            service.send({ type: "CLOSE", reason });
        },
        action() {
            service.send({ type: "ACTION" });
        },
        pause(source) {
            service.send({ type: "PAUSE", source });
        },
        resume(source) {
            service.send({ type: "RESUME", source });
        },
    };
}
