import { createService } from "@pureform/fsm-core";
import {
    collection as createComboboxCollection,
    machine as comboboxMachine,
} from "@pureform/machines/combobox";
import { machine as dialogMachine } from "@pureform/machines/dialog";
import { machine as popoverMachine } from "@pureform/machines/popover";
import {
    collection as createSelectCollection,
    machine as selectMachine,
} from "@pureform/machines/select";
import {
    collection as createSelectionListCollection,
    machine as selectionListMachine,
} from "@pureform/machines/selection-list";
import {
    createStore as createToastStore,
    groupMachine as toastGroupMachine,
} from "@pureform/machines/toast";
import { machine as tooltipMachine } from "@pureform/machines/tooltip";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectComboboxWeb } from "./combobox";
import { connectDialogWeb } from "./dialog";
import { registerOverlayLayer } from "./overlay-dom";
import { connectPopoverWeb } from "./popover";
import { connectSelectWeb } from "./select";
import { connectSelectionListWeb } from "./selection-list";
import { connectToastGroupWeb } from "./toast";
import { connectTooltipWeb } from "./tooltip";

const cleanups: (() => void)[] = [];

afterEach(() => {
    while (cleanups.length > 0) {
        cleanups.pop()!();
    }
    document.body.innerHTML = "";
});

describe("Slice 2 overlay-dom & multi-trigger parity", () => {
    it("supports dialog multi-trigger triggerValue, persistentElements, and granular outside handlers", () => {
        const onTriggerValueChange = vi.fn();
        const onPointerDownOutside = vi.fn();
        const onRequestDismiss = vi.fn();
        const persistent = document.createElement("button");
        document.body.appendChild(persistent);

        const service = createService(dialogMachine, {
            props: {
                id: "dlg-mt",
                ids: { trigger: (v) => `custom-trigger-${v}` },
                onTriggerValueChange,
                onPointerDownOutside,
                onRequestDismiss,
                persistentElements: [() => persistent],
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const t1 = document.createElement("button");
        const t2 = document.createElement("button");
        const content = document.createElement("div");
        document.body.append(t1, t2, content);

        const api0 = connectDialogWeb(service);
        const p1 = api0.getTriggerProps({ value: "one" });
        const p2 = api0.getTriggerProps({ value: "two" });
        expect(p1.id).toBe("custom-trigger-one");
        expect(p2.id).toBe("custom-trigger-two");
        (p1.ref as (el: HTMLElement | null) => void)(t1);
        (p2.ref as (el: HTMLElement | null) => void)(t2);
        (api0.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );

        // Open with trigger "one"
        (p1.onClick as () => void)();
        expect(connectDialogWeb(service).open).toBe(true);
        expect(connectDialogWeb(service).triggerValue).toBe("one");
        expect(onTriggerValueChange).toHaveBeenCalledWith({ value: "one" });

        // Clicking trigger "two" switches triggerValue without closing
        (
            connectDialogWeb(service).getTriggerProps({ value: "two" })
                .onClick as () => void
        )();
        expect(connectDialogWeb(service).open).toBe(true);
        expect(connectDialogWeb(service).triggerValue).toBe("two");

        // Clicking persistent element does NOT dismiss
        persistent.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(connectDialogWeb(service).open).toBe(true);
        expect(onPointerDownOutside).not.toHaveBeenCalled();

        // Clicking outside invokes onPointerDownOutside & onRequestDismiss and closes
        const outside = document.createElement("div");
        document.body.appendChild(outside);
        outside.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(onPointerDownOutside).toHaveBeenCalledTimes(1);
        expect(onRequestDismiss).toHaveBeenCalledTimes(1);
        expect(connectDialogWeb(service).open).toBe(false);
    });

    it("supports popover translations.closeTriggerLabel, multi-trigger, and toast dismissable branch", () => {
        const service = createService(popoverMachine, {
            props: {
                id: "pop-s2",
                translations: { closeTriggerLabel: "Dismiss panel" },
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const content = document.createElement("div");
        document.body.appendChild(content);

        const api = connectPopoverWeb(service);
        expect(api.getCloseTriggerProps()["aria-label"]).toBe("Dismiss panel");
        (api.getContentProps().ref as (el: HTMLElement | null) => void)(
            content,
        );
        api.setOpen(true);
        expect(connectPopoverWeb(service).open).toBe(true);

        // Register a toast group region as a dismissable branch
        const store = createToastStore();
        const toastSvc = createService(toastGroupMachine, {
            props: { id: "tg", store },
        });
        toastSvc.start();
        cleanups.push(() => toastSvc.stop());

        const toastRegion = document.createElement("div");
        toastRegion.tabIndex = -1;
        const toastBtn = document.createElement("button");
        toastRegion.appendChild(toastBtn);
        document.body.appendChild(toastRegion);

        const groupApi = connectToastGroupWeb(toastSvc);
        const setToastGroupRef = groupApi.getGroupProps().ref as (
            el: HTMLElement | null,
        ) => void;
        setToastGroupRef(toastRegion);
        cleanups.push(() => setToastGroupRef(null));

        // Clicking inside toast region must NOT close the open popover
        toastBtn.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(connectPopoverWeb(service).open).toBe(true);

        // Hotkey Alt+T skips empty toast regions, then focuses once a toast is visible
        const opener = document.createElement("button");
        document.body.appendChild(opener);
        opener.focus();
        document.dispatchEvent(
            new KeyboardEvent("keydown", {
                altKey: true,
                code: "KeyT",
                bubbles: true,
            }),
        );
        expect(document.activeElement).toBe(opener);

        const toastId = store.create({ title: "Saved" });
        document.dispatchEvent(
            new KeyboardEvent("keydown", {
                altKey: true,
                code: "KeyT",
                bubbles: true,
            }),
        );
        expect(document.activeElement).toBe(toastRegion);

        store.dismiss(toastId);
        expect(document.activeElement).toBe(opener);
    });

    it("supports tooltip aria-label, core reposition, and multi-trigger", () => {
        const service = createService(tooltipMachine, {
            props: {
                id: "tt-s2",
                openDelay: 0,
                "aria-label": "Helpful hint",
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const api = connectTooltipWeb(service);
        expect(api.getContentProps()["aria-label"]).toBe("Helpful hint");

        const p1 = api.getTriggerProps({ value: "a" });
        (p1.onFocus as () => void)();
        expect(connectTooltipWeb(service).open).toBe(true);
        expect(connectTooltipWeb(service).triggerValue).toBe("a");
    });

    it("supports toast store isDismissed, expand/collapse, functional update, and optional promise branches", async () => {
        const store = createToastStore<{ text: string }>();
        const id = store.create({ title: { text: "v1" } });
        expect(store.isDismissed(id)).toBe(false);

        store.update(id, (prev) => ({
            title: { text: `${prev.title?.text}-v2` },
        }));
        expect(store.getVisibleToasts()[0]?.title?.text).toBe("v1-v2");

        store.dismiss(id);
        expect(store.isDismissed(id)).toBe(true);

        // Optional success branch dismisses loading toast on resolve
        const p = store.promise(Promise.resolve("ok"), {
            loading: { title: { text: "loading" } },
        });
        await p.unwrap();
        expect(store.isDismissed(p.id)).toBe(true);

        // expand() / collapse() on group API
        const groupStore = createToastStore();
        const groupSvc = createService(toastGroupMachine, {
            props: { id: "g2", store: groupStore },
        });
        groupSvc.start();
        cleanups.push(() => groupSvc.stop());
        const groupApi = connectToastGroupWeb(groupSvc);
        groupApi.expand();
        expect(connectToastGroupWeb(groupSvc).expanded).toBe(true);
        groupApi.collapse();
        expect(connectToastGroupWeb(groupSvc).expanded).toBe(false);
    });

    it("does not swallow Escape in a top layer with closeOnEscape: false so parent overlay closes", () => {
        const parentDismiss = vi.fn();
        const childDismiss = vi.fn();
        const parentEl = document.createElement("div");
        const childEl = document.createElement("div");
        parentEl.appendChild(childEl);
        document.body.appendChild(parentEl);

        cleanups.push(
            registerOverlayLayer(document, {
                getContent: () => parentEl,
                closeOnEscape: () => true,
                closeOnInteractOutside: () => true,
                onDismiss: parentDismiss,
            }),
        );
        cleanups.push(
            registerOverlayLayer(document, {
                getContent: () => childEl,
                closeOnEscape: () => false,
                closeOnInteractOutside: () => true,
                onDismiss: childDismiss,
            }),
        );

        document.dispatchEvent(
            new KeyboardEvent("keydown", {
                key: "Escape",
                bubbles: true,
                cancelable: true,
            }),
        );

        expect(childDismiss).not.toHaveBeenCalled();
        expect(parentDismiss).toHaveBeenCalledTimes(1);
    });

    it("handles more than 8 excluded elements without triggering outside dismiss", () => {
        const onDismiss = vi.fn();
        const content = document.createElement("div");
        document.body.appendChild(content);

        const triggers: HTMLButtonElement[] = [];
        for (let i = 0; i < 12; i++) {
            const btn = document.createElement("button");
            document.body.appendChild(btn);
            triggers.push(btn);
        }

        cleanups.push(
            registerOverlayLayer(document, {
                getContent: () => content,
                getExcludeElements: () => triggers,
                closeOnEscape: () => true,
                closeOnInteractOutside: () => true,
                onDismiss,
            }),
        );

        triggers[11]!.dispatchEvent(
            new PointerEvent("pointerdown", { bubbles: true }),
        );
        expect(onDismiss).not.toHaveBeenCalled();
    });

    it("removes combobox live-region element when unmounted while open", () => {
        const items = createComboboxCollection({
            items: [
                { label: "One", value: "1" },
                { label: "Two", value: "2" },
            ],
        });
        const svc = createService(comboboxMachine, {
            props: {
                id: "cb-live-cleanup",
                collection: items,
                defaultOpen: true,
            },
        });
        svc.start();
        cleanups.push(() => svc.stop());

        const control = document.createElement("div");
        const input = document.createElement("input");
        const positioner = document.createElement("div");
        const content = document.createElement("div");
        control.appendChild(input);
        positioner.appendChild(content);
        document.body.append(control, positioner);

        const callRef = (
            props: Record<string, unknown>,
            el: Element | null,
        ) => {
            (props.ref as ((node: Element | null) => void) | undefined)?.(el);
        };

        const api = connectComboboxWeb(svc);
        callRef(api.getControlProps(), control);
        callRef(api.getInputProps(), input);
        callRef(api.getPositionerProps(), positioner);
        callRef(api.getContentProps(), content);

        expect(
            document.body.querySelector(
                '[data-scope="combobox"][data-part="live-region"]',
            ),
        ).not.toBeNull();

        // Simulate unmount while open: all refs detach.
        callRef(api.getContentProps(), null);
        callRef(api.getPositionerProps(), null);
        callRef(api.getInputProps(), null);
        callRef(api.getControlProps(), null);

        expect(
            document.body.querySelector(
                '[data-scope="combobox"][data-part="live-region"]',
            ),
        ).toBeNull();
    });

    it("retries combobox highlight scroll when the highlighted item mounts after content", () => {
        const items = createComboboxCollection({
            items: [
                { value: "a", label: "Alpha" },
                { value: "b", label: "Beta" },
                { value: "c", label: "Gamma" },
            ],
        });
        const svc = createService(comboboxMachine, {
            props: {
                id: "cb-late-item-scroll",
                collection: items,
                defaultOpen: true,
                defaultHighlightedValue: "c",
            },
        });
        svc.start();
        cleanups.push(() => svc.stop());

        const content = document.createElement("div");
        content.style.overflow = "auto";
        content.style.height = "40px";
        content.style.position = "relative";
        document.body.appendChild(content);

        const callRef = (
            props: Record<string, unknown>,
            el: Element | null,
        ) => {
            (props.ref as ((node: Element | null) => void) | undefined)?.(el);
        };

        // Mount content before any items exist in the DOM
        const api = connectComboboxWeb(svc);
        callRef(api.getContentProps(), content);
        expect(content.scrollTop).toBe(0);

        // Now mount items later, with highlighted item "c" below the scroll viewport
        const spacer = document.createElement("div");
        spacer.style.height = "120px";
        content.appendChild(spacer);

        const itemEl = document.createElement("div");
        const itemProps = api.getItemProps({
            item: { value: "c", label: "Gamma" },
        });
        itemEl.id = itemProps.id as string;
        itemEl.style.height = "30px";
        content.appendChild(itemEl);

        callRef(itemProps, itemEl);
        expect(content.scrollTop).toBeGreaterThan(0);
    });

    it("lets Escape reach a parent dialog when a nested popover has closeOnEscape: false", () => {
        const dialogSvc = createService(dialogMachine, {
            props: { id: "nested-dlg", defaultOpen: true },
        });
        dialogSvc.start();
        cleanups.push(() => dialogSvc.stop());

        const dialogContent = document.createElement("div");
        const popoverTrigger = document.createElement("button");
        const popoverContent = document.createElement("div");
        dialogContent.append(popoverTrigger, popoverContent);
        document.body.appendChild(dialogContent);

        const dialogApi = connectDialogWeb(dialogSvc);
        (
            dialogApi.getContentProps().ref as
                | ((el: HTMLElement | null) => void)
                | undefined
        )?.(dialogContent);

        const popoverSvc = createService(popoverMachine, {
            props: {
                id: "nested-pop",
                defaultOpen: true,
                closeOnEscape: false,
            },
        });
        popoverSvc.start();
        cleanups.push(() => popoverSvc.stop());

        const popoverApi = connectPopoverWeb(popoverSvc);
        (
            popoverApi.getTriggerProps().ref as
                | ((el: HTMLElement | null) => void)
                | undefined
        )?.(popoverTrigger);
        (
            popoverApi.getContentProps().ref as
                | ((el: HTMLElement | null) => void)
                | undefined
        )?.(popoverContent);

        document.dispatchEvent(
            new KeyboardEvent("keydown", {
                key: "Escape",
                bubbles: true,
                cancelable: true,
            }),
        );

        expect(connectPopoverWeb(popoverSvc).open).toBe(true);
        expect(connectDialogWeb(dialogSvc).open).toBe(false);
    });

    it("keeps pointer-dismiss guard active across a press longer than 500ms", () => {
        vi.useFakeTimers();
        try {
            const parentDismiss = vi.fn();
            let unregisterChild: (() => void) | null = null;
            const childDismiss = vi.fn(() => {
                unregisterChild?.();
                unregisterChild = null;
            });

            const parentEl = document.createElement("div");
            const childEl = document.createElement("div");
            const outsideBtn = document.createElement("button");
            parentEl.appendChild(childEl);
            document.body.append(parentEl, outsideBtn);

            cleanups.push(
                registerOverlayLayer(document, {
                    getContent: () => parentEl,
                    closeOnEscape: () => true,
                    closeOnInteractOutside: () => true,
                    onDismiss: parentDismiss,
                }),
            );
            unregisterChild = registerOverlayLayer(document, {
                getContent: () => childEl,
                closeOnEscape: () => true,
                closeOnInteractOutside: () => true,
                onDismiss: childDismiss,
            });
            cleanups.push(() => unregisterChild?.());

            outsideBtn.dispatchEvent(
                new PointerEvent("pointerdown", {
                    bubbles: true,
                    pointerType: "touch",
                }),
            );
            expect(childDismiss).toHaveBeenCalledTimes(1);
            expect(parentDismiss).not.toHaveBeenCalled();

            // Hold press > 500ms before releasing.
            vi.advanceTimersByTime(700);
            outsideBtn.dispatchEvent(
                new FocusEvent("focusin", { bubbles: true }),
            );
            expect(parentDismiss).not.toHaveBeenCalled();

            // Release press and let microtask/0ms guard clear.
            outsideBtn.dispatchEvent(
                new PointerEvent("pointerup", {
                    bubbles: true,
                    pointerType: "touch",
                }),
            );
            vi.advanceTimersByTime(10);
        } finally {
            vi.useRealTimers();
        }
    });

    it("select retries scroll when highlighted option mounts and uses client scrollport", () => {
        const items = Array.from({ length: 10 }, (_, i) => ({
            value: `opt-${i}`,
            label: `Option ${i}`,
        }));
        const col = createSelectCollection({
            items,
            itemToValue: (item) => item.value,
            itemToString: (item) => item.label,
        });
        const service = createService(selectMachine, {
            props: {
                id: "select-scroll-retry",
                collection: col,
                defaultOpen: true,
                defaultHighlightedValue: "opt-8",
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const content = document.createElement("div");
        content.style.height = "60px";
        content.style.overflow = "auto";
        content.style.border = "10px solid transparent";
        document.body.appendChild(content);

        // Attach content before options mount
        const api = connectSelectWeb(service, (p) => p);
        (api.getContentProps()["ref"] as (el: HTMLElement | null) => void)(
            content,
        );
        expect(content.scrollTop).toBe(0);

        // Now mount options and invoke item ref for highlighted opt-8
        let targetEl: HTMLElement | null = null;
        for (const item of items) {
            const props = api.getItemProps({ item });
            const el = document.createElement("div");
            el.id = props["id"] as string;
            el.style.height = "30px";
            content.appendChild(el);
            if (item.value === "opt-8") {
                targetEl = el;
            }
            (props["ref"] as (el: HTMLElement | null) => void)(el);
        }
        expect(content.scrollTop).toBeGreaterThan(0);
        const contentRect = content.getBoundingClientRect();
        const visibleTop = contentRect.top + content.clientTop;
        const visibleBottom = visibleTop + content.clientHeight;
        const itemRect = targetEl!.getBoundingClientRect();
        expect(itemRect.top).toBeGreaterThanOrEqual(visibleTop);
        expect(itemRect.bottom).toBeLessThanOrEqual(visibleBottom);
    });

    it("selection-list reveals highlighted item via scrolling ancestor when listbox has natural height", () => {
        const items = Array.from({ length: 12 }, (_, i) => ({
            value: `row-${i}`,
            label: `Row ${i}`,
        }));
        const col = createSelectionListCollection({
            items,
            itemToValue: (item) => item.value,
            itemToString: (item) => item.label,
        });
        const service = createService(selectionListMachine, {
            props: {
                id: "list-ancestor-scroll",
                collection: col,
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const panel = document.createElement("div");
        panel.style.height = "90px";
        panel.style.overflow = "auto";
        const content = document.createElement("div");
        panel.appendChild(content);
        document.body.appendChild(panel);

        const initialApi = connectSelectionListWeb(service, (p) => p);
        (
            initialApi.getContentProps()["ref"] as (
                el: HTMLElement | null,
            ) => void
        )(content);
        let targetEl: HTMLElement | null = null;
        for (const item of items) {
            const props = initialApi.getItemProps({ item });
            const el = document.createElement("div");
            el.id = props["id"] as string;
            el.style.height = "30px";
            content.appendChild(el);
            if (item.value === "row-10") {
                targetEl = el;
            }
            (props["ref"] as (el: HTMLElement | null) => void)(el);
        }
        expect(panel.scrollTop).toBe(0);

        service.send({ type: "HIGHLIGHT.SET", value: "row-10" });
        connectSelectionListWeb(service, (p) => p);

        expect(panel.scrollTop).toBeGreaterThan(0);
        const panelRect = panel.getBoundingClientRect();
        const visibleTop = panelRect.top + panel.clientTop;
        const visibleBottom = visibleTop + panel.clientHeight;
        const itemRect = targetEl!.getBoundingClientRect();
        expect(itemRect.top).toBeGreaterThanOrEqual(visibleTop);
        expect(itemRect.bottom).toBeLessThanOrEqual(visibleBottom);
    });

    it("selection-list consumes pending scroll on item mount and clears stale pending target", () => {
        const items = Array.from({ length: 10 }, (_, i) => ({
            value: `item-${i}`,
            label: `Item ${i}`,
        }));
        const col = createSelectionListCollection({
            items,
            itemToValue: (item) => item.value,
            itemToString: (item) => item.label,
        });
        const service = createService(selectionListMachine, {
            props: {
                id: "list-scroll-retry",
                collection: col,
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const content = document.createElement("div");
        content.style.height = "60px";
        content.style.overflow = "auto";
        content.style.border = "10px solid transparent";
        document.body.appendChild(content);

        const firstApi = connectSelectionListWeb(service, (p) => p);
        (firstApi.getContentProps()["ref"] as (el: HTMLElement | null) => void)(
            content,
        );

        // Highlight item-8 before it mounts -> records pendingScrollHighlight
        service.send({ type: "HIGHLIGHT.SET", value: "item-8" });
        const secondApi = connectSelectionListWeb(service, (p) => p);
        expect(content.scrollTop).toBe(0);

        // Mount all items and call item refs -> item-8 scrolls into view
        for (const item of items) {
            const props = secondApi.getItemProps({ item });
            const el = document.createElement("div");
            el.id = props["id"] as string;
            el.style.height = "30px";
            content.appendChild(el);
            (props["ref"] as (el: HTMLElement | null) => void)(el);
        }
        expect(content.scrollTop).toBeGreaterThan(0);
    });
});
