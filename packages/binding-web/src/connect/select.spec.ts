import { createService } from "@pureform/fsm-core";
import * as select from "@pureform/machines/select";
import { describe, expect, it } from "vitest";

import { connectSelectWeb, scrollHighlightedOptionIntoView } from "./select";

const identity = <T extends Record<string, unknown>>(props: T) => props;

describe("connectSelectWeb", () => {
    it("preserves empty-string option identities in active-descendant attributes", () => {
        const collection = select.collection({
            items: [
                { value: "", label: "None" },
                { value: "a", label: "Alpha" },
            ],
        });
        const service = createService(select.machine, {
            props: { id: "sel", collection },
        });
        service.start();
        service.send({ type: "TRIGGER.CLICK" });
        service.send({ type: "ITEM.POINTER_MOVE", value: "" });

        const api = connectSelectWeb(service, identity);
        const contentProps = api.getContentProps();
        const itemProps = api.getItemProps({
            item: { value: "", label: "None" },
        });
        expect(contentProps["aria-activedescendant"]).toBe(itemProps.id);
        expect(contentProps["data-activedescendant"]).toBe(itemProps.id);
        service.stop();
    });

    it("blocks option click when the select is readOnly", () => {
        const collection = select.collection({
            items: [{ value: "a", label: "Alpha" }],
        });
        const service = createService(select.machine, {
            props: { id: "sel-ro", collection, readOnly: true },
        });
        service.start();
        service.send({ type: "OPEN" });

        const api = connectSelectWeb(service, identity);
        const itemProps = api.getItemProps({
            item: { value: "a", label: "Alpha" },
        });
        (itemProps.onClick as () => void)();
        expect(service.context.get("value")).toEqual([]);
        service.stop();
    });

    it("re-syncs the hidden select when a controlled owner rejects a native change", () => {
        const collection = select.collection({
            items: [
                { value: "a", label: "Alpha" },
                { value: "b", label: "Beta" },
            ],
        });
        const service = createService(select.machine, {
            props: { id: "sel-ctrl", collection, value: ["a"] },
        });
        service.start();

        const api = connectSelectWeb(service, identity);
        const hiddenProps = api.getHiddenSelectProps();
        const fakeSelect = {
            value: "b",
            selectedIndex: 1,
            options: [
                { value: "a", selected: false },
                { value: "b", selected: true },
            ],
            selectedOptions: [{ value: "b" }],
        };
        (
            hiddenProps.onChange as (event: {
                currentTarget: typeof fakeSelect;
            }) => void
        )({ currentTarget: fakeSelect });

        expect(fakeSelect.value).toBe("a");
        service.stop();
    });

    it("scrolls only the listbox container when the highlighted option is out of view", () => {
        const content = document.createElement("div");
        content.style.height = "100px";
        content.style.overflow = "auto";
        const spacer = document.createElement("div");
        spacer.style.height = "200px";
        const item = document.createElement("div");
        item.id = "sel:item:z";
        item.style.height = "40px";
        content.setAttribute("aria-activedescendant", item.id);
        content.append(spacer, item);
        document.body.appendChild(content);

        expect(content.scrollTop).toBe(0);
        scrollHighlightedOptionIntoView(content);
        expect(content.scrollTop).toBeGreaterThan(0);

        content.remove();
    });
});
