import { createService } from "@pureform/fsm-core";
import { createFakeHost } from "@pureform/fsm-host/testing";
import { describe, expect, it, vi } from "vitest";

import * as snackbar from ".";

function start(props: snackbar.Props = {}) {
    const host = createFakeHost();
    const service = createService(snackbar.machine, {
        props: { id: "bar", ...props },
        host: { timer: host.timer },
    });
    service.start();
    const api = () => snackbar.createApi(service);
    return {
        service,
        host,
        api,
        update(next: snackbar.Props) {
            service.updateProps({ id: "bar", ...next });
        },
        stop() {
            service.stop();
        },
    };
}

describe("snackbar machine (platform-agnostic FSM)", () => {
    it("opens and closes via setOpen", () => {
        const { api, stop } = start({ defaultOpen: true });
        expect(api().open).toBe(true);
        api().setOpen(false);
        expect(api().open).toBe(false);
        api().setOpen(true);
        expect(api().open).toBe(true);
        stop();
    });

    it("closes after its duration with reason timeout", () => {
        const onOpenChange = vi.fn();
        const { api, host, stop } = start({
            defaultOpen: true,
            duration: 1000,
            onOpenChange,
        });
        host.timer.advanceBy(999);
        expect(api().open).toBe(true);
        host.timer.advanceBy(1);
        expect(api().open).toBe(false);
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith({
            open: false,
            reason: "timeout",
        });
        stop();
    });

    it("stays open with no duration (duration: null)", () => {
        const { api, host, stop } = start({
            defaultOpen: true,
            duration: null,
        });
        host.timer.advanceBy(60_000);
        expect(api().open).toBe(true);
        stop();
    });

    it("holds its time while pointer or focus is inside and restarts countdown once both leave", () => {
        const onOpenChange = vi.fn();
        const { api, host, stop } = start({
            defaultOpen: true,
            duration: 100,
            onOpenChange,
        });
        api().pause("focus");
        expect(api().paused).toBe(true);
        host.timer.advanceBy(200);
        expect(api().open).toBe(true);

        api().pause("pointer");
        api().resume("focus");
        expect(api().paused).toBe(true);
        host.timer.advanceBy(200);
        expect(api().open).toBe(true);

        api().resume("pointer");
        expect(api().paused).toBe(false);
        host.timer.advanceBy(99);
        expect(api().open).toBe(true);
        host.timer.advanceBy(1);
        expect(api().open).toBe(false);
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith({
            open: false,
            reason: "timeout",
        });
        stop();
    });

    it("reports action, then closes with reason action", () => {
        const onAction = vi.fn();
        const onOpenChange = vi.fn();
        const { api, stop } = start({
            defaultOpen: true,
            onAction,
            onOpenChange,
        });
        api().action();
        expect(onAction).toHaveBeenCalledOnce();
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith({
            open: false,
            reason: "action",
        });
        expect(api().open).toBe(false);
        stop();
    });

    it("closes with close and escape reasons", () => {
        const onOpenChange = vi.fn();
        const { api, stop } = start({ defaultOpen: true, onOpenChange });
        api().close("close");
        expect(onOpenChange).toHaveBeenLastCalledWith({
            open: false,
            reason: "close",
        });
        expect(api().open).toBe(false);
        api().setOpen(true);
        api().close("escape");
        expect(onOpenChange).toHaveBeenLastCalledWith({
            open: false,
            reason: "escape",
        });
        expect(api().open).toBe(false);
        stop();
    });

    it("controlled: asks, and moves only with the prop", () => {
        const onOpenChange = vi.fn();
        const { api, update, stop } = start({ open: true, onOpenChange });
        api().close("close");
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith({
            open: false,
            reason: "close",
        });
        expect(api().open).toBe(true);
        update({ open: false, onOpenChange });
        expect(api().open).toBe(false);
        expect(onOpenChange).toHaveBeenCalledOnce();
        stop();
    });
});
