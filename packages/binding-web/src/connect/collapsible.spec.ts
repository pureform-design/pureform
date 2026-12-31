import { createService } from "@pureform/fsm-core";
import * as collapsible from "@pureform/machines/collapsible";
import { describe, expect, it, vi } from "vitest";

import { connectCollapsibleWeb } from "./collapsible";

describe("connectCollapsibleWeb", () => {
    it("wires trigger/content ARIA attributes and completes closing in jsdom without animation", async () => {
        const onExitComplete = vi.fn();
        const svc = createService(collapsible.machine, {
            props: { id: "col", onExitComplete },
        });
        svc.start();

        let api = connectCollapsibleWeb(svc);
        expect(api.getTriggerProps()["aria-expanded"]).toBe(false);
        expect(api.getTriggerProps()["aria-controls"]).toBe(
            "collapsible:col:content",
        );
        expect(api.getContentProps().hidden).toBe(true);

        (api.getTriggerProps().onClick as () => void)();
        api = connectCollapsibleWeb(svc);
        expect(api.open).toBe(true);
        expect(api.getTriggerProps()["aria-expanded"]).toBe(true);
        expect(api.getContentProps().hidden).toBe(false);

        (api.getTriggerProps().onClick as () => void)();
        connectCollapsibleWeb(svc);
        await Promise.resolve();
        api = connectCollapsibleWeb(svc);
        expect(api.state).toBe("closed");
        expect(api.getContentProps().hidden).toBe(true);
        expect(onExitComplete).toHaveBeenCalledTimes(1);

        svc.stop();
    });
});
