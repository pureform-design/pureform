import {
    createInteractionSource,
    type Interaction,
    type MutableInteractionSource,
} from "@pureform/binding-core/interaction";
import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it } from "vitest";

import * as menu from "../menu";
import { InteractionEmitter } from "./emitter";

/** A source and the interactions it hears, by type, with a press's pointer and origin. */
function recorded() {
    const source = createInteractionSource();
    const seen: Interaction[] = [];
    const origins: unknown[] = [];
    source.subscribe((interaction, _, origin) => {
        seen.push(interaction);
        origins.push(origin);
    });
    const types = () =>
        seen.map((interaction) =>
            interaction.type === "press"
                ? `press:${interaction.pointer}`
                : interaction.type === "focus"
                  ? `focus:${interaction.visible ? "visible" : "hidden"}`
                  : interaction.type,
        );
    return { source, seen, origins, types };
}

/** Item sources by value, as a binding passes `itemInteractionSource`. */
function recordedItems() {
    const items = new Map<string, ReturnType<typeof recorded>>();
    const of = (value: string) => {
        let item = items.get(value);
        if (!item) {
            item = recorded();
            items.set(value, item);
        }
        return item;
    };
    return {
        of,
        itemInteractionSource: (value: string): MutableInteractionSource =>
            of(value).source,
    };
}

describe("tabs", () => {
    it("ends a press once its surface is disabled, after the work that disabled it", async () => {
        const { source, types } = recorded();
        const emitter = new InteractionEmitter(() => source);
        emitter.disabled();
        emitter.hoverEnter();
        emitter.press("center", "keyboard");
        emitter.disabled();
        emitter.disabled();
        expect(types()).toEqual(["hoverEnter", "press:keyboard"]);
        await Promise.resolve();
        expect(types()).toEqual([
            "hoverEnter",
            "press:keyboard",
            "cancel",
            "hoverExit",
        ]);
        expect(source.state.pressed).toBe(false);
    });
});

describe("menu", () => {
    it("hovers the highlighted item and clears hover on close", () => {
        const items = recordedItems();
        const t = createTestMachine(menu.machine, {
            id: "menu",
            defaultOpen: true,
            itemInteractionSource: items.itemInteractionSource,
        });
        const api = () => menu.createApi(t.service);

        api().setHighlightedValue("copy");
        api().setHighlightedValue("paste");
        expect(items.of("copy").types()).toEqual(["hoverEnter", "hoverExit"]);
        expect(items.of("copy").origins).toEqual([undefined, undefined]);

        api().setOpen(false);
        expect(items.of("paste").types()).toEqual(["hoverEnter", "hoverExit"]);
        t.service.stop();
    });
});
