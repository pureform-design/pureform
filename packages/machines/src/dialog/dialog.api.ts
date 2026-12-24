import type { DialogApi, DialogService } from "./dialog.types";

export function connect(service: DialogService): DialogApi {
    const open = service.state.hasTag("open");

    return {
        open,
        modal: service.prop("modal"),
        role: service.prop("role"),
        setOpen(next: boolean) {
            if (next === open) return;
            service.send({ type: next ? "OPEN" : "CLOSE" });
        },
        openDialog() {
            if (open) return;
            service.send({ type: "OPEN" });
        },
        closeDialog() {
            if (!open) return;
            service.send({ type: "CLOSE" });
        },
    };
}
