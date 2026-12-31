import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { connect, machine } from "./index";
import type { PresenceProps } from "./index";

function start(props: PresenceProps = {}) {
    const service = createService(machine, { props });
    service.start();
    return {
        service,
        api: () => connect(service),
        updateProps: (next: PresenceProps) => service.updateProps(next),
        send: service.send,
        stop: () => service.stop(),
    };
}

describe("presence machine", () => {
    it("starts unmounted when present is false and mounted when present is true", () => {
        const closed = start({ present: false });
        expect(closed.api().present).toBe(false);
        expect(closed.api().state).toBe("unmounted");
        closed.stop();

        const open = start({ present: true });
        expect(open.api().present).toBe(true);
        expect(open.api().state).toBe("mounted");
        open.stop();
    });

    it("suspends unmount until UNMOUNT or ANIMATION.END arrives", () => {
        const onExitComplete = vi.fn();
        const t = start({
            present: true,
            onExitComplete,
        });

        t.updateProps({ present: false, onExitComplete });
        expect(t.api().state).toBe("unmountSuspended");
        expect(t.api().present).toBe(true);
        expect(onExitComplete).not.toHaveBeenCalled();

        t.send({ type: "ANIMATION.END" });
        expect(t.api().state).toBe("unmounted");
        expect(t.api().present).toBe(false);
        expect(onExitComplete).toHaveBeenCalledTimes(1);
        t.stop();
    });

    it("re-mounts if present returns to true during unmountSuspended", () => {
        const onExitComplete = vi.fn();
        const t = start({
            present: true,
            onExitComplete,
        });

        t.updateProps({ present: false, onExitComplete });
        expect(t.api().state).toBe("unmountSuspended");

        t.updateProps({ present: true, onExitComplete });
        expect(t.api().state).toBe("mounted");
        expect(t.api().present).toBe(true);
        expect(onExitComplete).not.toHaveBeenCalled();
        t.stop();
    });

    it("unmounts immediately when immediate is true", () => {
        const onExitComplete = vi.fn();
        const t = start({
            present: true,
            immediate: true,
            onExitComplete,
        });

        t.updateProps({ present: false, immediate: true, onExitComplete });
        expect(t.api().state).toBe("unmounted");
        expect(t.api().present).toBe(false);
        expect(onExitComplete).toHaveBeenCalledTimes(1);
        t.stop();
    });

    it("unmounts via api.skip() / api.unmount()", () => {
        const onExitComplete = vi.fn();
        const t = start({
            present: true,
            onExitComplete,
        });

        t.updateProps({ present: false, onExitComplete });
        t.api().skip();
        expect(t.api().state).toBe("unmounted");
        expect(onExitComplete).toHaveBeenCalledTimes(1);
        t.stop();
    });

    it("sets skipAnimation true on initial mount and false after present changes, and fires onEnterComplete", () => {
        const onEnterComplete = vi.fn();
        const t = start({
            present: true,
            onEnterComplete,
        });
        expect(t.api().skipAnimation).toBe(true);

        t.updateProps({ present: false, onEnterComplete });
        expect(t.api().skipAnimation).toBe(false);

        t.updateProps({ present: true, onEnterComplete });
        expect(t.api().skipAnimation).toBe(false);
        t.send({ type: "ENTER.COMPLETE" });
        expect(onEnterComplete).toHaveBeenCalledTimes(1);
        t.stop();
    });
});
