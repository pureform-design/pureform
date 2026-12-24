import { createInteractionSources } from "@pureform/binding-core/interaction";
import { createService } from "@pureform/fsm-core";
import { machine as pinInputMachine } from "@pureform/machines/pin-input";
import {
    collection as selectionListCollection,
    machine as selectionListMachine,
} from "@pureform/machines/selection-list";
import { machine as tagsInputMachine } from "@pureform/machines/tags-input";
import {
    createStore as createToastStore,
    groupMachine as toastGroupMachine,
    machine as toastMachine,
} from "@pureform/machines/toast";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connectPinInputWeb } from "./pin-input";
import { connectSelectionListWeb } from "./selection-list";
import { connectTagsInputWeb } from "./tags-input";
import { connectToastGroupWeb, connectToastWeb } from "./toast";

const cleanups: (() => void)[] = [];

afterEach(() => {
    while (cleanups.length > 0) {
        cleanups.pop()!();
    }
    document.body.innerHTML = "";
});

describe("connectSelectionListWeb", () => {
    it("wires listbox ARIA, keyboard navigation, and itemInteractionSource hover on highlight", () => {
        const items = [
            { value: "inbox", label: "Inbox" },
            { value: "starred", label: "Starred" },
            { value: "sent", label: "Sent", disabled: true },
        ];
        const col = selectionListCollection({ items });
        const sources = createInteractionSources();
        const events: string[] = [];
        sources("inbox").subscribe((e) => events.push(`inbox:${e.type}`));
        sources("starred").subscribe((e) => events.push(`starred:${e.type}`));

        const service = createService(selectionListMachine, {
            props: {
                id: "sl-1",
                collection: col,
                selectionMode: "multiple",
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const connect = () =>
            connectSelectionListWeb(service, undefined, {
                itemInteractionSource: (v) => sources(v),
            });

        let api = connect();
        const contentProps = api.getContentProps();
        expect(contentProps["role"]).toBe("listbox");
        expect(contentProps["aria-multiselectable"]).toBe("true");
        expect(contentProps["tabIndex"]).toBe(0);

        // Focus highlights first enabled item and emits hoverEnter
        (contentProps["onFocus"] as () => void)();
        api = connect();
        expect(api.highlightedValue).toBe("inbox");
        expect(events).toContain("inbox:hoverEnter");

        // ArrowDown moves highlight to starred, exits inbox hover and enters starred hover
        const keyDown = api.getContentProps()["onKeyDown"] as (
            e: KeyboardEvent,
        ) => void;
        keyDown(new KeyboardEvent("keydown", { key: "ArrowDown" }));
        api = connect();
        expect(api.highlightedValue).toBe("starred");
        expect(events).toContain("inbox:hoverExit");
        expect(events).toContain("starred:hoverEnter");

        // Enter selects starred
        keyDown(new KeyboardEvent("keydown", { key: "Enter" }));
        api = connect();
        expect(api.value).toEqual(["starred"]);
        expect(api.getItemProps({ item: items[1]! })["aria-selected"]).toBe(
            "true",
        );
    });

    it("cancels an active item pointer press when the item or list becomes disabled", () => {
        const items = [{ value: "inbox", label: "Inbox", disabled: false }];
        const sources = createInteractionSources();
        const service = createService(selectionListMachine, {
            props: {
                id: "sl-disable",
                collection: selectionListCollection({ items }),
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const connect = () =>
            connectSelectionListWeb(service, undefined, {
                itemInteractionSource: (v) => sources(v),
            });

        const el = document.createElement("div");
        const itemProps = connect().getItemProps({ item: items[0]! });
        (itemProps["onPointerDown"] as (e: PointerEvent) => void)({
            button: 0,
            pointerType: "mouse",
            clientX: 10,
            clientY: 10,
            currentTarget: el,
        } as unknown as PointerEvent);
        expect(sources("inbox").state.pressed).toBe(true);

        // Disabling the item ends the press
        const disabledItems = [
            { value: "inbox", label: "Inbox", disabled: true },
        ];
        service.updateProps({
            id: "sl-disable",
            collection: selectionListCollection({ items: disabledItems }),
        });
        connect().getItemProps({ item: disabledItems[0]! });
        expect(sources("inbox").state.pressed).toBe(false);
    });
});

describe("connectPinInputWeb", () => {
    it("renders OTP input props, distributes paste, and advances value on input", () => {
        const onValueComplete = vi.fn<() => void>();
        const service = createService(pinInputMachine, {
            props: {
                id: "pin-1",
                count: 4,
                otp: true,
                type: "numeric",
                onValueComplete,
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const api = connectPinInputWeb(service);
        const input0 = api.getInputProps({ index: 0 });
        expect(input0["autoComplete"]).toBe("one-time-code");
        expect(input0["inputMode"]).toBe("numeric");
        expect(input0["tabIndex"]).toBe(0);
        expect(api.getInputProps({ index: 1 })["tabIndex"]).toBe(-1);

        // Focus input 0, then paste distributes all 4 digits
        const el0 = document.createElement("input");
        (input0["onFocus"] as (e: { currentTarget: HTMLInputElement }) => void)(
            { currentTarget: el0 },
        );
        const clipboardEvent = {
            preventDefault: vi.fn<() => void>(),
            clipboardData: { getData: () => "4829" },
        } as unknown as ClipboardEvent;
        (input0["onPaste"] as (e: ClipboardEvent) => void)(clipboardEvent);

        const next = connectPinInputWeb(service);
        expect(next.value).toEqual(["4", "8", "2", "9"]);
        expect(next.getHiddenInputProps()["value"]).toBe("4829");
        expect(onValueComplete).toHaveBeenCalledWith({
            value: ["4", "8", "2", "9"],
            valueAsString: "4829",
        });
    });

    it("surfaces partial-PIN validation errors on the first empty visible cell", () => {
        const service = createService(pinInputMachine, {
            props: {
                id: "pin-partial",
                count: 4,
                defaultValue: ["1", "2", "", ""],
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        const api = connectPinInputWeb(service);
        const form = document.createElement("form");
        const cells: HTMLInputElement[] = [];
        for (let i = 0; i < 4; i++) {
            const props = api.getInputProps({ index: i });
            const el = document.createElement("input");
            el.type = props["type"] as string;
            el.value = props["value"] as string;
            (props["ref"] as (node: HTMLInputElement | null) => void)(el);
            cells.push(el);
            form.appendChild(el);
        }

        const hiddenProps = api.getHiddenInputProps();
        const hidden = document.createElement("input");
        hidden.type = hiddenProps["type"] as string;
        hidden.value = hiddenProps["value"] as string;
        hidden.minLength = hiddenProps["minLength"] as number;
        hidden.maxLength = hiddenProps["maxLength"] as number;
        hidden.pattern = hiddenProps["pattern"] as string;
        hidden.addEventListener("invalid", (e) => {
            (hiddenProps["onInvalid"] as (event: Event) => void)(e);
        });
        form.appendChild(hidden);
        document.body.appendChild(form);

        expect(form.checkValidity()).toBe(false);
        expect(form.reportValidity()).toBe(false);
        expect(document.activeElement).toBe(cells[2]);
        expect(cells[2]!.validity.customError).toBe(false);
    });
});

describe("connectTagsInputWeb", () => {
    it("commits tags on Enter and removes tags via chip remove trigger", () => {
        const service = createService(tagsInputMachine, {
            props: {
                id: "tags-1",
                defaultValue: ["alpha"],
            },
        });
        service.start();
        cleanups.push(() => service.stop());

        let api = connectTagsInputWeb(service);
        const inputEl = document.createElement("input");
        inputEl.value = "beta";
        const inputProps = api.getInputProps();
        (inputProps["onFocus"] as () => void)();
        (
            inputProps["onChange"] as (e: {
                currentTarget: HTMLInputElement;
            }) => void
        )({ currentTarget: inputEl });
        (
            api.getInputProps()["onKeyDown"] as (e: {
                key: string;
                currentTarget: HTMLInputElement;
                preventDefault: () => void;
            }) => void
        )({
            key: "Enter",
            currentTarget: inputEl,
            preventDefault: vi.fn<() => void>(),
        });

        api = connectTagsInputWeb(service);
        expect(api.value).toEqual(["alpha", "beta"]);

        // Chip remove trigger removes "alpha"
        const delProps = api.getChipRemoveProps({
            index: 0,
            value: "alpha",
        });
        (delProps["onClick"] as (e: MouseEvent) => void)(
            new MouseEvent("click"),
        );

        api = connectTagsInputWeb(service);
        expect(api.value).toEqual(["beta"]);
    });
});

describe("connectToastGroupWeb & connectToastWeb", () => {
    it("emits placement/CSS-var geometry and pauses/dismisses individual toasts", () => {
        const store = createToastStore({
            placement: "bottom-end",
            duration: 5000,
        });
        const id = store.create({
            title: "Saved",
            description: "All changes persisted",
        });

        const groupService = createService(toastGroupMachine, {
            props: { id: "tg-1", store },
        });
        groupService.start();
        cleanups.push(() => groupService.stop());

        const groupApi = connectToastGroupWeb(groupService);
        const groupProps = groupApi.getGroupProps();
        expect(groupProps["role"]).toBe("region");
        expect(groupProps["data-placement"]).toBe("bottom-end");

        const toasts = groupApi.getToasts();
        expect(toasts).toHaveLength(1);
        expect(toasts[0]!.id).toBe(id);

        const toastService = createService(toastMachine, {
            props: {
                ...toasts[0]!,
                index: 0,
                parent: groupService,
            },
        });
        toastService.start();
        cleanups.push(() => toastService.stop());

        const toastApi = connectToastWeb(toastService);
        const rootProps = toastApi.getRootProps();
        const style = rootProps["style"] as Record<string, string | number>;
        expect(style["--index"]).toBe(0);
        expect(style["--opacity"]).toBe(1);
        expect(rootProps["data-placement"]).toBe("bottom-end");

        // Close trigger dismisses the toast
        const closeProps = toastApi.getCloseTriggerProps();
        (closeProps["onClick"] as () => void)();
        expect(connectToastWeb(toastService).open).toBe(false);

        // Root ref identity is stable across re-connects so React doesn't re-run unmount cleanup
        expect(connectToastWeb(toastService).getRootProps()["ref"]).toBe(
            rootProps["ref"],
        );
    });

    it("replays MOUNT after service startup when rootRef runs before service.start()", async () => {
        const store = createToastStore({ duration: 5000 });
        store.create({ title: "Delayed start" });

        const groupService = createService(toastGroupMachine, {
            props: { id: "tg-replay", store },
        });
        groupService.start();
        cleanups.push(() => groupService.stop());

        const record = store.getVisibleToasts()[0]!;
        const toastService = createService(toastMachine, {
            props: { ...record, index: 0, parent: groupService },
        });
        cleanups.push(() => toastService.stop());

        // Simulate React commit: rootRef runs BEFORE toastService.start()
        const rootProps = connectToastWeb(toastService).getRootProps();
        const el = document.createElement("div");
        (rootProps["ref"] as (node: HTMLElement | null) => void)(el);
        expect(toastService.context.get("mounted")).toBe(false);

        // Simulate React useEffect: service starts after commit
        toastService.start();

        // Next animation frame / timer replays MOUNT
        await new Promise((r) => setTimeout(r, 30));
        expect(toastService.context.get("mounted")).toBe(true);
    });
});
