import type { DialogApi, DialogService } from "./dialog.types";

export function connect(service: DialogService): DialogApi {
    const open = service.state.hasTag("open");

    return {
        open,
        modal: service.prop("modal"),
        role: service.prop("role"),
        triggerValue: service.context.get("triggerValue"),
        setOpen(next: boolean) {
            const isOpen = service.state.hasTag("open");
            if (next === isOpen) return;
            service.send({ type: next ? "OPEN" : "CLOSE" });
        },
        setTriggerValue(value: string | null) {
            service.send({ type: "TRIGGER_VALUE.SET", value });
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
