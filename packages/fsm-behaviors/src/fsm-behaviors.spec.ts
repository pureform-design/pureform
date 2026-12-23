import { createListCollection } from "@pureform/fsm-collections";
import { createFakeHost } from "@pureform/fsm-host/testing";
import { describe, expect, it, vi } from "vitest";

import {
    withDismissable,
    withHighlight,
    withInteraction,
    withPresence,
    withRovingFocus,
    withTypeahead,
} from "./index";

describe("Composable behaviors", () => {
    it("withInteraction emits press/release/hover/focus/reset cleanly", () => {
        const emitted: unknown[] = [];
        const ctrl = withInteraction(() => ({
            emit(interaction) {
                emitted.push(interaction);
            },
        }));

        const id = ctrl.press("mouse", { x: 10, y: 20 });
        ctrl.hoverEnter();
        ctrl.focus(true);
        ctrl.release(id);
        ctrl.reset();

        expect(emitted).toEqual([
            {
                type: "press",
                id,
                origin: { x: 10, y: 20 },
                pointer: "mouse",
            },
            { type: "hoverEnter" },
            { type: "focus", visible: true },
            { type: "release", id },
            { type: "hoverExit" },
            { type: "blur" },
        ]);
    });

    it("withInteraction allocates distinct press ids across separate controllers", () => {
        const emitted: unknown[] = [];
        const sink = {
            emit(interaction: unknown) {
                emitted.push(interaction);
            },
        };
        const a = withInteraction(() => sink);
        const b = withInteraction(() => sink);

        const idA = a.press("mouse");
        const idB = b.press("mouse");
        expect(idA).not.toBe(idB);
        a.release(idA);
        b.release(idB);
    });

    it("withHighlight and withRovingFocus handle looping and RTL", () => {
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

        const rtl = withRovingFocus({
            collection: col,
            current: "b",
            orientation: "horizontal",
            dir: "rtl",
        });
        expect(rtl.onKey("ArrowRight")).toBe("a");
        expect(rtl.onKey("ArrowLeft")).toBe("c");
        expect(rtl.onKey("Home")).toBe("a");
        expect(rtl.onKey("End")).toBe("c");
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

    it("withDismissable and withPresence coordinate fake host", () => {
        const host = createFakeHost();
        const dismissed = vi.fn();
        const unsubDismiss = withDismissable(host.dismissLayer, {
            onDismiss: dismissed,
        });
        host.dismissLayer.triggerEscape();
        expect(dismissed).toHaveBeenCalledTimes(1);
        unsubDismiss();

        const exited = vi.fn();
        withPresence(host.presence, "content", exited);
        expect(exited).not.toHaveBeenCalled();
        host.presence.finishExit();
        expect(exited).toHaveBeenCalledTimes(1);
    });
});
