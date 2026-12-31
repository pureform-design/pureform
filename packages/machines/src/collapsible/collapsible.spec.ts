import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import * as collapsible from ".";

describe("collapsible machine", () => {
    it("transitions closed -> open -> closing -> closed and fires onOpenChange & onExitComplete", () => {
        const onOpenChange = vi.fn();
        const onExitComplete = vi.fn();
        const service = createService(collapsible.machine, {
            props: {
                id: "col-1",
                onOpenChange,
                onExitComplete,
            },
        });
        service.start();

        let api = collapsible.createApi(service);
        expect(api.open).toBe(false);
        expect(api.visible).toBe(false);
        expect(api.state).toBe("closed");

        api.setOpen(true);
        api = collapsible.createApi(service);
        expect(api.open).toBe(true);
        expect(api.visible).toBe(true);
        expect(api.state).toBe("open");
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: true });

        api.setOpen(false);
        api = collapsible.createApi(service);
        expect(api.open).toBe(false);
        expect(api.visible).toBe(true);
        expect(api.state).toBe("closing");
        expect(onOpenChange).toHaveBeenLastCalledWith({ open: false });

        service.send({ type: "ANIMATION.END" });
        api = collapsible.createApi(service);
        expect(api.state).toBe("closed");
        expect(api.visible).toBe(false);
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        service.stop();
    });

    it("respects disabled, collapsible: false, collapsedHeight, and measureSize()", () => {
        const service = createService(collapsible.machine, {
            props: {
                id: "col-2",
                defaultOpen: true,
                collapsible: false,
                collapsedHeight: 40,
                trackTabbableElements: true,
            },
        });
        service.start();

        let api = collapsible.createApi(service);
        expect(api.open).toBe(true);
        expect(api.collapsible).toBe(false);
        expect(api.trackTabbableElements).toBe(true);

        // Cannot close when collapsible is false
        api.setOpen(false);
        expect(collapsible.createApi(service).open).toBe(true);

        // Explicit size measurement updates API size
        api.measureSize({ width: 320, height: 180 });
        api = collapsible.createApi(service);
        expect(api.size).toEqual({ width: 320, height: 180 });

        service.stop();

        // When closed with collapsedHeight, visible remains true
        const collapsed = createService(collapsible.machine, {
            props: {
                id: "col-3",
                defaultOpen: false,
                collapsedHeight: "48px",
            },
        });
        collapsed.start();
        expect(collapsible.createApi(collapsed).visible).toBe(true);
        expect(collapsible.createApi(collapsed).collapsedHeight).toBe("48px");
        collapsed.stop();
    });

    it("supports controlled open prop", () => {
        const onOpenChange = vi.fn();
        const service = createService(collapsible.machine, {
            props: {
                id: "col-ctrl",
                open: false,
                onOpenChange,
            },
        });
        service.start();

        collapsible.createApi(service).setOpen(true);
        expect(onOpenChange).toHaveBeenCalledWith({ open: true });
        // Controlled: stays closed until prop updates
        expect(collapsible.createApi(service).open).toBe(false);

        service.updateProps({ id: "col-ctrl", open: true, onOpenChange });
        expect(collapsible.createApi(service).open).toBe(true);

        service.updateProps({ id: "col-ctrl", open: false, onOpenChange });
        expect(collapsible.createApi(service).state).toBe("closing");

        service.stop();
    });
});
