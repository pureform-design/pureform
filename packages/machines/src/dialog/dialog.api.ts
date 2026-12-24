import type { DialogApi, DialogService } from "./dialog.types";

export function connect(service: DialogService): DialogApi {
    const open = service.state.hasTag("open");

    return {
        open,
        modal: service.prop("modal"),
        role: service.prop("role"),
        setOpen(next: boolean) {
            const isOpen = service.state.hasTag("open");
            if (next === isOpen) return;
            service.send({ type: next ? "OPEN" : "CLOSE" });
        },
        openDialog() {
            if (service.state.hasTag("open")) return;
            service.send({ type: "OPEN" });
        },
        closeDialog() {
            if (!service.state.hasTag("open")) return;
            service.send({ type: "CLOSE" });
        },
    };
}
