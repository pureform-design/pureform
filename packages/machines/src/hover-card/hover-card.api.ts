import type { HoverCardApi, HoverCardService } from "./hover-card.types";

export function connect(service: HoverCardService): HoverCardApi {
    const open = service.state.hasTag("open");

    return {
        open,
        currentPlacement: service.context.get("currentPlacement"),
        triggerValue: service.context.get("triggerValue"),
        setOpen(next: boolean) {
            if (next) {
                if (service.state.matches("open")) return;
                service.send({ type: "OPEN" });
            } else {
                if (service.state.get() === "closed") return;
                service.send({ type: "CLOSE" });
            }
        },
        setTriggerValue(value: string | null) {
            service.send({ type: "TRIGGER_VALUE.SET", value });
        },
        reposition(options) {
            if (options?.placement) {
                service.send({
                    type: "POSITIONING.SET",
                    placement: options.placement,
                });
            }
        },
    };
}
