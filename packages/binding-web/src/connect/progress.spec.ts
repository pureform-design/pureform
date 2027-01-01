import { createService } from "@pureform/fsm-core";
import * as progress from "@pureform/machines/progress";
import { describe, expect, it } from "vitest";

import { connectProgressWeb } from "./progress";

describe("connectProgressWeb", () => {
    it("exposes progressbar ARIA attributes, range sizing, and indeterminate state", () => {
        const svc = createService(progress.machine, {
            props: { id: "pr", defaultValue: 40, min: 0, max: 100 },
        });
        svc.start();

        let api = connectProgressWeb(svc);
        const root = api.getRootProps();
        expect(root.role).toBe("progressbar");
        expect(root["aria-valuenow"]).toBe(40);
        expect(root["aria-valuetext"]).toBe("40%");
        expect(root["aria-labelledby"]).toBe("progress:pr:label");
        expect(root["data-state"]).toBe("loading");

        const range = api.getRangeProps();
        expect((range.style as Record<string, unknown>).width).toBe("40%");

        api.setValue(null);
        api = connectProgressWeb(svc);
        expect(api.getRootProps()["aria-valuenow"]).toBeUndefined();
        expect(api.getRootProps()["data-state"]).toBe("indeterminate");
        expect(api.getViewProps({ state: "indeterminate" }).hidden).toBe(false);
        expect(api.getViewProps({ state: "complete" }).hidden).toBe(true);

        svc.stop();
    });
});
