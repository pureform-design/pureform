import { createService } from "@pureform/fsm-core";
import { createFakeHost } from "@pureform/fsm-host/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connect, machine, resetTooltipStore } from "./index";
import type { TooltipProps } from "./index";

function start(
    props: TooltipProps = {},
    host = createFakeHost(),
) {
    const service = createService(machine, {
        props,
        host: { timer: host.timer },
    });
    service.start();
    return {
        service,
        host,
        api: () => connect(service),
        updateProps: (next: TooltipProps) => service.updateProps(next),
        send: service.send,
        stop: () => service.stop(),
    };
}

describe("tooltip machine", () => {
    afterEach(() => {
        resetTooltipStore();
    });

    it("opens after openDelay and closes after closeDelay", () => {
        const onOpenChange = vi.fn();
        const t = start({
            id: "tt1",
            openDelay: 300,
            closeDelay: 150,
            onOpenChange,
        });

        expect(t.api().open).toBe(false);

        t.send({ type: "POINTER_ENTER" });
        expect(t.service.state.get()).toBe("opening");
        expect(t.api().open).toBe(false);

        t.host.timer.advanceBy(299);
        expect(t.api().open).toBe(false);

        t.host.timer.advanceBy(1);
        expect(t.api().open).toBe(true);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: true });

        t.send({ type: "POINTER_LEAVE" });
        expect(t.service.state.get()).toBe("closing");
        expect(t.api().open).toBe(true);

        t.host.timer.advanceBy(150);
        expect(t.api().open).toBe(false);
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: false });
        t.stop();
    });

    it("keeps interactive tooltip open when moving pointer to content", () => {
        const t = start({
            id: "tt2",
            openDelay: 0,
            closeDelay: 200,
            interactive: true,
        });

        t.send({ type: "POINTER_ENTER" });
        expect(t.api().open).toBe(true);

        t.send({ type: "POINTER_LEAVE" });
        expect(t.service.state.get()).toBe("closing");

        t.send({ type: "CONTENT.POINTER_ENTER" });
        expect(t.service.state.get()).toBe("open");

        t.host.timer.advanceBy(500);
        expect(t.api().open).toBe(true);

        t.send({ type: "CONTENT.POINTER_LEAVE" });
        t.host.timer.advanceBy(200);
        expect(t.api().open).toBe(false);
        t.stop();
    });

    it("opens immediately on focus and closes on blur or escape", () => {
        const t = start({ id: "tt3", openDelay: 500 });

        t.send({ type: "FOCUS" });
        expect(t.api().open).toBe(true);

        t.send({ type: "ESCAPE" });
        expect(t.api().open).toBe(false);

        t.send({ type: "FOCUS" });
        expect(t.api().open).toBe(true);

        t.send({ type: "BLUR" });
        expect(t.api().open).toBe(false);
        t.stop();
    });

    it("closes an active tooltip and skips openDelay when another opens", () => {
        const host = createFakeHost();
        const t1 = start(
            { id: "tt-a", openDelay: 300, closeDelay: 100 },
            host,
        );
        const t2 = start(
            { id: "tt-b", openDelay: 300, closeDelay: 100 },
            host,
        );

        t1.send({ type: "POINTER_ENTER" });
        host.timer.advanceBy(300);
        expect(t1.api().open).toBe(true);

        t2.send({ type: "POINTER_ENTER" });
        expect(t2.api().open).toBe(true);
        expect(t1.api().open).toBe(false);

        t1.stop();
        t2.stop();
    });

    it("does not open when disabled and closes when disabled becomes true", () => {
        const t = start({ id: "tt4", disabled: true });
        t.send({ type: "FOCUS" });
        expect(t.api().open).toBe(false);

        t.updateProps({ id: "tt4", disabled: false });
        t.send({ type: "FOCUS" });
        expect(t.api().open).toBe(true);

        t.updateProps({ id: "tt4", disabled: true });
        expect(t.api().open).toBe(false);
        t.stop();
    });

    it("respects controlled open prop", () => {
        const onOpenChange = vi.fn();
        const t = start({
            id: "tt5",
            open: false,
            onOpenChange,
        });

        t.send({ type: "FOCUS" });
        expect(t.api().open).toBe(false);
        expect(onOpenChange).toHaveBeenCalledWith({ open: true });

        t.updateProps({ id: "tt5", open: true, onOpenChange });
        expect(t.api().open).toBe(true);

        t.updateProps({ id: "tt5", open: false, onOpenChange });
        expect(t.api().open).toBe(false);
        t.stop();
    });
});
