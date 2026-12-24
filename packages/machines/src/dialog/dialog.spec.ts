import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { connect, machine } from "./index";
import type { DialogProps } from "./index";

function start(props: DialogProps = {}) {
    const service = createService(machine, { props });
    service.start();
    return {
        service,
        api: () => connect(service),
        updateProps: (next: DialogProps) => service.updateProps(next),
        send: service.send,
        stop: () => service.stop(),
    };
}

describe("dialog machine", () => {
    it("opens and closes uncontrolled via API and events", () => {
        const onOpenChange = vi.fn();
        const t = start({ id: "d1", onOpenChange });

        expect(t.api().open).toBe(false);
        expect(t.api().modal).toBe(true);
        expect(t.api().role).toBe("dialog");

        t.api().setOpen(true);
        expect(t.api().open).toBe(true);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: true });

        t.send({ type: "TOGGLE" });
        expect(t.api().open).toBe(false);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: false });
        t.stop();
    });

    it("supports defaultOpen", () => {
        const t = start({ defaultOpen: true });
        expect(t.api().open).toBe(true);
        t.stop();
    });

    it("respects controlled open prop", () => {
        const onOpenChange = vi.fn();
        const t = start({ open: false, onOpenChange });

        t.api().setOpen(true);
        expect(t.api().open).toBe(false);
        expect(onOpenChange).toHaveBeenCalledWith({ open: true });

        t.updateProps({ open: true, onOpenChange });
        expect(t.api().open).toBe(true);

        t.api().setOpen(false);
        expect(t.api().open).toBe(true);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: false });

        t.updateProps({ open: false, onOpenChange });
        expect(t.api().open).toBe(false);
        t.stop();
    });

    it("defaults closeOnInteractOutside to false for alertdialog", () => {
        const t = start({ role: "alertdialog" });
        expect(t.service.prop("closeOnInteractOutside")).toBe(false);
        expect(t.api().role).toBe("alertdialog");
        t.stop();
    });
});
