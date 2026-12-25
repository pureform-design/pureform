import { createListCollection } from "@pureform/fsm-collections";
import { createFakeHost } from "@pureform/fsm-host/testing";
import { describe, expect, it } from "vitest";

import { withHighlight, withTypeahead } from "./index";

describe("Composable behaviors", () => {
    it("withHighlight handles looping and clamping", () => {
        const col = createListCollection({
            items: [
                { value: "a", label: "A" },
                { value: "b", label: "B" },
                { value: "c", label: "C" },
            ],
        });

        expect(
            withHighlight({ collection: col, current: "c", loop: true }).next(),
        ).toBe("a");
        expect(
            withHighlight({
                collection: col,
                current: "c",
                loop: false,
            }).next(),
        ).toBe("c");
        expect(
            withHighlight({ collection: col, current: "a", loop: true }).prev(),
        ).toBe("c");
        expect(
            withHighlight({
                collection: col,
                current: "a",
                loop: false,
            }).prev(),
        ).toBe("a");
    });

    it("withTypeahead buffers characters and resets after timeout", () => {
        const host = createFakeHost();
        const col = createListCollection({
            items: [
                { value: "ca", label: "Canada" },
                { value: "cl", label: "Chile" },
                { value: "cn", label: "China" },
            ],
        });

        const ta = withTypeahead({ timer: host.timer, timeoutMs: 300 });
        expect(ta.push("c", col, null)).toBe("ca");
        expect(ta.push("h", col, "ca")).toBe("cl");
        expect(ta.push("i", col, "cl")).toBe("cl");
        expect(ta.push("n", col, "cl")).toBe("cn");

        host.timer.advanceBy(350);
        expect(ta.push("c", col, "cn")).toBe("ca");
    });
});
