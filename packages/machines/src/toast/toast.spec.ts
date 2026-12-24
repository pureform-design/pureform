import {
    createService,
    type Machine,
    type MachineProps,
    type MachineSchema,
} from "@pureform/fsm-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as toast from ".";

function createTestService<S extends MachineSchema>(
    machine: Machine<S>,
    initialProps: MachineProps<S>,
) {
    let currentProps = initialProps;
    const service = createService(machine, { props: currentProps });
    service.start();
    return {
        service,
        send: service.send,
        state: () => service.state.get(),
        context: <K extends keyof S["context"] & string>(key: K) =>
            service.context.get(key),
        updateProps: (next: MachineProps<S>) => {
            currentProps = { ...currentProps, ...next };
            service.updateProps(currentProps);
        },
        stop: () => service.stop(),
    };
}

afterEach(() => {
    vi.useRealTimers();
});

describe("toast store and machines (headless)", () => {
    it("exports the anatomy including icon", () => {
        expect(toast.anatomy.keys()).toEqual([
            "group",
            "root",
            "title",
            "description",
            "actionTrigger",
            "closeTrigger",
            "icon",
        ]);
    });

    it("creates, updates, queues overflow past max, and removes toasts in the store", () => {
        const store = toast.createStore({ placement: "bottom-end", max: 2 });
        const id1 = store.success({ title: "One" });
        const id2 = store.error({ title: "Two" });
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual([id2, id1]);

        const id3 = store.warning({ title: "Three" });
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual([id2, id1]);
        expect(store.isVisible(id3)).toBe(false);

        store.update(id2, { title: "Two updated", type: "info" });
        expect(store.getVisibleToasts().find((t) => t.id === id2)?.title).toBe(
            "Two updated",
        );

        // Removing a visible toast promotes the queued toast
        store.remove(id2);
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual([id3, id1]);
        expect(store.isVisible(id3)).toBe(true);
        expect(store.getCount()).toBe(2);
    });

    it("syncs group machine with store and pauses/resumes on hover", () => {
        const store = toast.createStore({ placement: "bottom-end" });
        const group = createTestService(toast.group.machine, {
            id: "toaster",
            store,
        });
        const id = store.info({ title: "Hello", duration: 5000 });
        expect(toast.group.createApi(group.service).getToasts()).toHaveLength(
            1,
        );

        group.send({ type: "GROUP.POINTER_ENTER" });
        expect(group.state()).toBe("expanded");
        expect(store.getVisibleToasts()[0]?.paused).toBe(true);

        group.send({ type: "GROUP.POINTER_LEAVE" });
        expect(group.state()).toBe("idle");
        expect(store.getVisibleToasts()[0]?.paused).toBe(false);

        toast.group.createApi(group.service).dismiss(id);
        expect(store.getVisibleToasts()[0]?.dismissing).toBe(true);
        group.stop();
    });

    it("auto-dismisses after duration and removes after removeDelay", () => {
        vi.useFakeTimers();
        const store = toast.createStore({ duration: 1000, removeDelay: 200 });
        const group = createTestService(toast.group.machine, {
            id: "toaster",
            store,
        });
        store.info({ title: "Auto" });
        const record = store.getVisibleToasts()[0]!;
        const item = createTestService(toast.machine, {
            ...record,
            index: 0,
            parent: group.service,
        });

        expect(item.state()).toBe("visible");
        vi.advanceTimersByTime(1000);
        expect(item.state()).toBe("dismissing");
        expect(toast.createApi(item.service).open).toBe(false);

        vi.advanceTimersByTime(200);
        expect(item.state()).toBe("unmounted");
        expect(store.getCount()).toBe(0);

        item.stop();
        group.stop();
    });

    it("persists loading toasts until dismissed", () => {
        vi.useFakeTimers();
        const store = toast.createStore({ duration: 1000, removeDelay: 100 });
        const group = createTestService(toast.group.machine, {
            id: "toaster",
            store,
        });
        store.loading({ title: "Uploading", closable: false });
        const record = store.getVisibleToasts()[0]!;
        const item = createTestService(toast.machine, {
            ...record,
            index: 0,
            parent: group.service,
        });

        expect(item.state()).toBe("visible:persist");
        vi.advanceTimersByTime(10_000);
        expect(item.state()).toBe("visible:persist");

        toast.createApi(item.service).dismiss();
        expect(item.state()).toBe("dismissing");
        vi.advanceTimersByTime(100);
        expect(store.getCount()).toBe(0);

        item.stop();
        group.stop();
    });

    it("transitions promise toasts from loading to success or error", async () => {
        const store = toast.createStore();
        const { id, unwrap } = store.promise(Promise.resolve("ok"), {
            loading: { title: "Loading" },
            success: (val) => ({ title: `Done: ${val}` }),
            error: { title: "Failed" },
        });
        expect(id).toBeTruthy();
        await unwrap();
        expect(store.getVisibleToasts()[0]).toMatchObject({
            id,
            type: "success",
            title: "Done: ok",
        });
    });

    it("handles UPDATE_DURATION while paused and stays paused when loading resolves while hovered", () => {
        vi.useFakeTimers();
        try {
            const store = toast.createStore({
                duration: 2000,
                removeDelay: 100,
            });
            const groupService = createService(toast.groupMachine, {
                props: { id: "g-paused", store },
            });
            groupService.start();

            const id = store.create({
                title: "Loading...",
                type: "loading",
                duration: 2000,
            });
            const record = store.getVisibleToasts()[0]!;
            const baseProps = {
                ...record,
                index: 0,
                parent: groupService,
                paused: true,
            };
            const itemService = createService(toast.machine, {
                props: baseProps,
            });
            itemService.start();

            // Initially in visible:persist because type === "loading"
            expect(itemService.state.get()).toBe("visible:persist");

            // Resolves to success while still paused -> must enter visible:paused, NOT auto-dismiss
            itemService.updateProps({
                ...baseProps,
                id,
                type: "success",
                duration: 2000,
                paused: true,
            });
            expect(itemService.state.get()).toBe("visible:paused");
            vi.advanceTimersByTime(5000);
            expect(itemService.state.get()).toBe("visible:paused");

            // Updating to infinite duration while paused enters visible:persist
            itemService.updateProps({
                ...baseProps,
                id,
                type: "loading",
                duration: Number.POSITIVE_INFINITY,
                paused: true,
            });
            expect(itemService.state.get()).toBe("visible:persist");

            itemService.stop();
            groupService.stop();
        } finally {
            vi.useRealTimers();
        }
    });

    it("invalidates promise ownership when create/upsert reuses an ID and still calls finally", async () => {
        const store = toast.createStore();
        let resolvePromise!: (v: string) => void;
        const p = new Promise<string>((r) => {
            resolvePromise = r;
        });
        const onFinally = vi.fn();

        const { id, unwrap } = store.promise(
            p,
            {
                loading: { title: "Saving..." },
                success: { title: "Saved!" },
                error: { title: "Failed" },
                finally: onFinally,
            },
            { id: "shared-id" },
        );

        // Non-promise upsert reuses the same ID, invalidating the pending promise's ownership
        store.upsert({ id, title: "Replaced", type: "info" });
        expect(store.getVisibleToasts()[0]!.title).toBe("Replaced");

        resolvePromise("ok");
        await expect(unwrap()).resolves.toBe("ok");

        // Stale promise does not overwrite the replacement, but finally still runs
        expect(store.getVisibleToasts()[0]!.title).toBe("Replaced");
        expect(store.getVisibleToasts()[0]!.type).toBe("info");
        expect(onFinally).toHaveBeenCalledTimes(1);
    });
});
