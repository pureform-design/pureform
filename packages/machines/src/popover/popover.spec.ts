import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { connect, machine } from "./index";
import type { PopoverProps } from "./index";

function start(props: PopoverProps = {}) {
    const service = createService(machine, { props });
    service.start();
    return {
        service,
        api: () => connect(service),
        updateProps: (next: PopoverProps) => service.updateProps(next),
        send: service.send,
        stop: () => service.stop(),
    };
}

describe("popover machine", () => {
    it("opens and closes uncontrolled via API and TOGGLE", () => {
        const onOpenChange = vi.fn();
        const t = start({ id: "p1", onOpenChange });

        expect(t.api().open).toBe(false);
        expect(t.api().modal).toBe(false);
        expect(t.api().currentPlacement).toBe("bottom-start");

        t.send({ type: "TOGGLE" });
        expect(t.api().open).toBe(true);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: true });

        t.api().close({ restoreFocus: false });
        expect(t.api().open).toBe(false);
        expect(t.service.context.get("skipRestoreFocus")).toBe(true);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: false });

        t.api().setOpen(true);
        expect(t.service.context.get("skipRestoreFocus")).toBe(false);
        t.stop();
    });

    it("supports controlled open prop", () => {
        const onOpenChange = vi.fn();
        const t = start({ open: false, onOpenChange });

        t.api().setOpen(true);
        expect(t.api().open).toBe(false);
        expect(onOpenChange).toHaveBeenCalledWith({ open: true });

        t.updateProps({ open: true, onOpenChange });
        expect(t.api().open).toBe(true);

        t.updateProps({ open: false, onOpenChange });
        expect(t.api().open).toBe(false);
        t.stop();
    });

    it("updates currentPlacement on POSITIONING.SET", () => {
        const t = start({
            defaultOpen: true,
            positioning: { placement: "top" },
        });
        expect(t.api().currentPlacement).toBe("top");
        t.send({ type: "POSITIONING.SET", placement: "bottom-end" });
        expect(t.api().currentPlacement).toBe("bottom-end");
        t.stop();
    });
});
