import { createPartRegistry, createService } from "@pureform/fsm-core";
import { createWebPosition } from "@pureform/fsm-web";
import * as select from "@pureform/machines/select";
import { describe, expect, it } from "vitest";

import { trackFloatingPosition } from "./overlay-dom";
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

    it("aligns absolute select positioning to a bordered offset parent in a real browser", () => {
        const container = document.createElement("div");
        container.style.position = "relative";
        container.style.border = "10px solid transparent";
        container.style.padding = "12px";
        container.style.margin = "20px";

        const anchor = document.createElement("button");
        anchor.style.display = "block";
        anchor.style.width = "100px";
        anchor.style.height = "32px";

        const floating = document.createElement("div");
        floating.style.width = "100px";
        floating.style.height = "40px";

        container.append(anchor, floating);
        document.body.appendChild(container);

        const parts = createPartRegistry();
        parts.bind("trigger", anchor);
        parts.bind("positioner", floating);

        const position = createWebPosition(parts);
        const stop = position.track({
            anchorPart: "trigger",
            floatingPart: "positioner",
            placement: "bottom-start",
            strategy: "absolute",
            offset: 4,
            flip: false,
            shift: false,
        });

        const anchorRect = anchor.getBoundingClientRect();
        const floatingRect = floating.getBoundingClientRect();
        expect(floating.style.position).toBe("absolute");
        expect(Math.round(floatingRect.left)).toBe(Math.round(anchorRect.left));
        expect(Math.round(floatingRect.top)).toBe(
            Math.round(anchorRect.bottom + 4),
        );

        stop();
        container.remove();
    });

    it("clamps --available-height and matches wide trigger width when fitViewport and sameWidth are enabled", () => {
        const anchor = document.createElement("button");
        anchor.style.position = "fixed";
        anchor.style.left = "16px";
        anchor.style.bottom = "120px";
        anchor.style.width = "360px";
        anchor.style.height = "40px";

        const floating = document.createElement("div");
        floating.style.width = "200px";
        floating.style.height = "400px";

        document.body.append(anchor, floating);

        const parts = createPartRegistry();
        parts.bind("trigger", anchor);
        parts.bind("positioner", floating);

        const position = createWebPosition(parts);
        const stop = position.track({
            anchorPart: "trigger",
            floatingPart: "positioner",
            placement: "bottom-start",
            strategy: "fixed",
            offset: 4,
            flip: true,
            shift: true,
            sameWidth: true,
            fitViewport: true,
        });

        const availHeight = Number.parseFloat(
            floating.style.getPropertyValue("--available-height"),
        );
        expect(availHeight).toBeGreaterThan(0);
        expect(availHeight).toBeLessThanOrEqual(window.innerHeight);
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe(
            "360px",
        );
        expect(floating.style.width).toBe("360px");

        stop();
        anchor.remove();
        floating.remove();
    });

    it("clamps --available-height and sets --pf-same-width in trackFloatingPosition when fitViewport and sameWidth are enabled", () => {
        const anchor = document.createElement("button");
        anchor.style.position = "fixed";
        anchor.style.left = "16px";
        anchor.style.bottom = "120px";
        anchor.style.width = "360px";
        anchor.style.height = "40px";

        const floating = document.createElement("div");
        floating.style.width = "200px";
        floating.style.height = "400px";

        document.body.append(anchor, floating);

        const stop = trackFloatingPosition(
            {
                getAnchor: () => anchor,
                getPositioner: () => floating,
            },
            {
                placement: "bottom-start",
                strategy: "fixed",
                gutter: 4,
                overflowPadding: 8,
                flip: true,
                shift: true,
                sameWidth: true,
                fitViewport: true,
            },
        );

        const availHeight = Number.parseFloat(
            floating.style.getPropertyValue("--available-height"),
        );
        expect(availHeight).toBeGreaterThan(0);
        expect(availHeight).toBeLessThanOrEqual(window.innerHeight);
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe(
            "360px",
        );
        expect(floating.style.width).toBe("360px");

        stop();
        anchor.remove();
        floating.remove();
    });

    it("keeps a full-viewport sameWidth overlay at x=0 even when initially hidden during fitViewport positioning", () => {
        const viewportW = window.innerWidth;
        const anchor = document.createElement("button");
        anchor.style.position = "fixed";
        anchor.style.left = "0px";
        anchor.style.top = "40px";
        anchor.style.width = `${viewportW}px`;
        anchor.style.height = "40px";
        anchor.getBoundingClientRect = () => new DOMRect(0, 40, viewportW, 40);

        const floating = document.createElement("div");
        floating.hidden = true;
        floating.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);

        document.body.append(anchor, floating);

        const parts = createPartRegistry();
        parts.bind("trigger", anchor);
        parts.bind("positioner", floating);

        const stopFsm = createWebPosition(parts).track({
            anchorPart: "trigger",
            floatingPart: "positioner",
            placement: "bottom-start",
            strategy: "fixed",
            offset: 4,
            flip: true,
            shift: true,
            sameWidth: true,
            fitViewport: true,
            overflowPadding: 8,
        });
        expect(floating.style.left).toBe("8px");
        expect(floating.style.width).toBe(`${viewportW - 16}px`);
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe(
            `${viewportW - 16}px`,
        );
        stopFsm();

        const stopTrack = trackFloatingPosition(
            {
                getAnchor: () => anchor,
                getPositioner: () => floating,
            },
            {
                placement: "bottom-start",
                strategy: "fixed",
                gutter: 4,
                overflowPadding: 8,
                flip: true,
                shift: true,
                sameWidth: true,
                fitViewport: true,
            },
        );
        expect(floating.style.transform).toContain("translate3d(8px,");
        expect(floating.style.width).toBe(`${viewportW - 16}px`);
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe(
            `${viewportW - 16}px`,
        );
        stopTrack();

        anchor.remove();
        floating.remove();
    });

    it("caps --available-height to the padded viewport when anchor is scrolled off-screen and restores inline width on stop", () => {
        const viewportH = window.innerHeight;
        const anchor = document.createElement("button");
        anchor.getBoundingClientRect = () =>
            new DOMRect(16, viewportH + 150, 200, 40);

        const floating = document.createElement("div");
        floating.style.width = "350px";
        floating.style.minWidth = "120px";
        floating.getBoundingClientRect = () => new DOMRect(0, 0, 200, 800);

        document.body.append(anchor, floating);

        const parts = createPartRegistry();
        parts.bind("trigger", anchor);
        parts.bind("positioner", floating);

        const stopFsm = createWebPosition(parts).track({
            anchorPart: "trigger",
            floatingPart: "positioner",
            placement: "top-start",
            strategy: "fixed",
            offset: 4,
            flip: false,
            shift: true,
            sameWidth: true,
            fitViewport: true,
            overflowPadding: 8,
        });
        expect(
            Number.parseFloat(
                floating.style.getPropertyValue("--available-height"),
            ),
        ).toBeLessThanOrEqual(Math.max(0, viewportH - 16));
        expect(floating.style.width).toBe("200px");
        stopFsm();
        expect(floating.style.width).toBe("350px");
        expect(floating.style.minWidth).toBe("120px");
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe("");

        const stopTrack = trackFloatingPosition(
            {
                getAnchor: () => anchor,
                getPositioner: () => floating,
            },
            {
                placement: "top-start",
                strategy: "fixed",
                gutter: 4,
                overflowPadding: 8,
                flip: false,
                shift: true,
                sameWidth: true,
                fitViewport: true,
            },
        );
        expect(
            Number.parseFloat(
                floating.style.getPropertyValue("--available-height"),
            ),
        ).toBeLessThanOrEqual(Math.max(0, viewportH - 16));
        expect(floating.style.width).toBe("200px");
        stopTrack();
        expect(floating.style.width).toBe("350px");
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe("");

        anchor.remove();
        floating.remove();
    });

    it("preserves prior --pf-same-width on one-shot reposition and recomputes top when --available-height enlarges the overlay", () => {
        const anchor = document.createElement("button");
        let anchorTop = 112;
        anchor.getBoundingClientRect = () =>
            new DOMRect(16, anchorTop, 320, 40);

        const floating = document.createElement("div");
        floating.getBoundingClientRect = () => {
            const avail = Number.parseFloat(
                floating.style.getPropertyValue("--available-height"),
            );
            const h = Number.isNaN(avail) ? 400 : Math.min(400, avail);
            return new DOMRect(0, 0, 320, h);
        };

        document.body.append(anchor, floating);

        const parts = createPartRegistry();
        parts.bind("trigger", anchor);
        parts.bind("positioner", floating);

        const pos = createWebPosition(parts);
        const stopContinuous = pos.track({
            anchorPart: "trigger",
            floatingPart: "positioner",
            placement: "top-start",
            strategy: "fixed",
            offset: 4,
            flip: false,
            shift: true,
            sameWidth: true,
            fitViewport: true,
            overflowPadding: 8,
        });
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe(
            "320px",
        );

        // One-shot tracker (like POSITIONING.SET / reposition()) must restore prior --pf-same-width
        const stopOneShot = pos.track({
            anchorPart: "trigger",
            floatingPart: "positioner",
            placement: "top-start",
            strategy: "fixed",
            offset: 4,
            flip: false,
            shift: true,
            sameWidth: true,
            fitViewport: true,
            overflowPadding: 8,
        });
        stopOneShot();
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe(
            "320px",
        );

        // Moving anchor down increases --available-height from 100px to 538px, enlarging the
        // 400px overlay; top must be recomputed to anchorTop - offset - 400 = 146px.
        anchorTop = 550;
        window.dispatchEvent(new Event("scroll"));
        expect(floating.style.top).toBe("146px");

        stopContinuous();
        expect(floating.style.getPropertyValue("--pf-same-width")).toBe("");
        anchor.remove();
        floating.remove();
    });

    it("exposes clearTrigger, valueText, list props, translations, ids, and persistFocus", () => {
        const collection = select.collection({
            items: [{ value: "a", label: "Alpha" }],
        });
        const service = createService(select.machine, {
            props: {
                id: "sel-parts",
                collection,
                defaultValue: ["a"],
                ids: { clearTrigger: "custom-clear" },
                translations: { clearTriggerLabel: "Reset selection" },
            },
        });
        service.start();

        const api = connectSelectWeb(service, identity);
        const clearProps = api.getClearTriggerProps();
        expect(clearProps.id).toBe("custom-clear");
        expect(clearProps["aria-label"]).toBe("Reset selection");
        expect(clearProps.hidden).toBe(false);
        (clearProps.onClick as (e: Record<string, unknown>) => void)({});
        expect(service.context.get("value")).toEqual([]);

        const valueTextProps = api.getValueTextProps();
        expect(valueTextProps["data-part"]).toBe("value-text");

        const listProps = api.getListProps();
        expect(listProps["data-part"]).toBe("list");
        expect(listProps.role).toBe("listbox");

        const preventDefault = () => {
            prevented = true;
        };
        let prevented = false;
        const itemProps = api.getItemProps({
            item: { value: "a", label: "Alpha" },
            persistFocus: false,
        });
        (itemProps.onPointerDown as (e: Record<string, unknown>) => void)({
            button: 0,
            preventDefault,
        });
        expect(prevented).toBe(false);
        service.stop();
    });
});
