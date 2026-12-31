import { createService } from "@pureform/fsm-core";
import { createFakeHost } from "@pureform/fsm-host/testing";
import { describe, expect, it, vi } from "vitest";

import { connect, machine } from "./index";
import type { HoverCardProps } from "./index";

function start(props: HoverCardProps = {}, host = createFakeHost()) {
    const service = createService(machine, {
        props,
        host: { timer: host.timer },
    });
    service.start();
    return {
        service,
        host,
        api: () => connect(service),
        updateProps: (next: HoverCardProps) => service.updateProps(next),
        send: service.send,
        stop: () => service.stop(),
    };
}

describe("hover-card machine", () => {
    it("defaults openDelay to 600ms and closeDelay to 300ms", () => {
        const onOpenChange = vi.fn();
        const hc = start({ id: "hc1", onOpenChange });

        expect(hc.api().open).toBe(false);
        expect(hc.api().currentPlacement).toBe("bottom");

        hc.send({ type: "POINTER_ENTER" });
        expect(hc.service.state.get()).toBe("opening");
        expect(hc.api().open).toBe(false);

        hc.host.timer.advanceBy(599);
        expect(hc.api().open).toBe(false);

        hc.host.timer.advanceBy(1);
        expect(hc.service.state.get()).toBe("open");
        expect(hc.api().open).toBe(true);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: true });

        hc.send({ type: "POINTER_LEAVE" });
        expect(hc.service.state.get()).toBe("closing");
        expect(hc.api().open).toBe(true);

        hc.host.timer.advanceBy(299);
        expect(hc.api().open).toBe(true);

        hc.host.timer.advanceBy(1);
        expect(hc.service.state.get()).toBe("closed");
        expect(hc.api().open).toBe(false);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: false });

        hc.stop();
    });

    it("cancels pending open when pointer leaves before openDelay", () => {
        const onOpenChange = vi.fn();
        const hc = start({ id: "hc-cancel", openDelay: 400, onOpenChange });

        hc.send({ type: "POINTER_ENTER" });
        hc.host.timer.advanceBy(200);
        hc.send({ type: "POINTER_LEAVE" });
        expect(hc.service.state.get()).toBe("closed");

        hc.host.timer.advanceBy(500);
        expect(hc.api().open).toBe(false);
        expect(onOpenChange).not.toHaveBeenCalled();

        hc.stop();
    });

    it("stays open when pointer or focus enters content during closing", () => {
        const hc = start({ id: "hc2", openDelay: 0, closeDelay: 250 });

        hc.send({ type: "POINTER_ENTER" });
        expect(hc.api().open).toBe(true);

        hc.send({ type: "POINTER_LEAVE" });
        expect(hc.service.state.get()).toBe("closing");

        hc.send({ type: "CONTENT.POINTER_ENTER" });
        expect(hc.service.state.get()).toBe("open");

        hc.host.timer.advanceBy(500);
        expect(hc.api().open).toBe(true);

        hc.send({ type: "CONTENT.POINTER_LEAVE" });
        expect(hc.service.state.get()).toBe("closing");

        hc.send({ type: "CONTENT.FOCUS" });
        expect(hc.service.state.get()).toBe("open");

        hc.host.timer.advanceBy(500);
        expect(hc.api().open).toBe(true);

        hc.send({ type: "CONTENT.POINTER_LEAVE" });
        hc.host.timer.advanceBy(250);
        expect(hc.api().open).toBe(false);

        hc.stop();
    });

    it("opens immediately on focus and closes on blur or escape", () => {
        const hc = start({ id: "hc3", openDelay: 600 });

        hc.send({ type: "FOCUS" });
        expect(hc.api().open).toBe(true);

        hc.send({ type: "ESCAPE" });
        expect(hc.api().open).toBe(false);

        hc.send({ type: "FOCUS" });
        expect(hc.api().open).toBe(true);

        hc.send({ type: "BLUR" });
        expect(hc.api().open).toBe(false);

        hc.stop();
    });

    it("respects closeOnEscape: false", () => {
        const hc = start({
            id: "hc-esc",
            defaultOpen: true,
            closeOnEscape: false,
        });

        hc.send({ type: "ESCAPE" });
        expect(hc.api().open).toBe(true);

        hc.stop();
    });

    it("does not open when disabled and closes if disabled becomes true", () => {
        const hc = start({ id: "hc-dis", disabled: true, openDelay: 0 });

        hc.send({ type: "POINTER_ENTER" });
        expect(hc.api().open).toBe(false);

        hc.send({ type: "FOCUS" });
        expect(hc.api().open).toBe(false);

        hc.updateProps({ id: "hc-dis", disabled: false, openDelay: 0 });
        hc.api().setOpen(true);
        expect(hc.api().open).toBe(true);

        hc.updateProps({ id: "hc-dis", disabled: true, openDelay: 0 });
        expect(hc.api().open).toBe(false);

        hc.stop();
    });

    it("supports controlled open mode", () => {
        const onOpenChange = vi.fn();
        const hc = start({
            id: "hc-ctrl",
            open: false,
            openDelay: 0,
            closeDelay: 0,
            onOpenChange,
        });

        hc.send({ type: "POINTER_ENTER" });
        expect(onOpenChange).toHaveBeenCalledWith({ open: true });
        expect(hc.api().open).toBe(false);

        hc.updateProps({
            id: "hc-ctrl",
            open: true,
            openDelay: 0,
            closeDelay: 0,
            onOpenChange,
        });
        expect(hc.api().open).toBe(true);

        hc.send({ type: "POINTER_LEAVE" });
        expect(onOpenChange).toHaveBeenCalledWith({ open: false });
        expect(hc.api().open).toBe(true);

        hc.updateProps({
            id: "hc-ctrl",
            open: false,
            openDelay: 0,
            closeDelay: 0,
            onOpenChange,
        });
        expect(hc.api().open).toBe(false);

        hc.stop();
    });

    it("tracks triggerValue (uncontrolled and controlled) and reposition", () => {
        const onTriggerValueChange = vi.fn();
        const hc = start({
            id: "hc-mt",
            openDelay: 0,
            defaultTriggerValue: "a",
            onTriggerValueChange,
        });

        expect(hc.api().triggerValue).toBe("a");

        hc.send({ type: "POINTER_ENTER", value: "b" });
        expect(hc.api().open).toBe(true);
        expect(hc.api().triggerValue).toBe("b");
        expect(onTriggerValueChange).toHaveBeenCalledWith({ value: "b" });

        hc.api().setTriggerValue("c");
        expect(hc.api().triggerValue).toBe("c");
        expect(onTriggerValueChange).toHaveBeenCalledWith({ value: "c" });

        hc.api().reposition({ placement: "top-end" });
        expect(hc.api().currentPlacement).toBe("top-end");

        hc.stop();
    });
});
