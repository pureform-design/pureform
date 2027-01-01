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

    it("handles HTTP ok:false responses, throwing formatters, and callback replacements in promise()", async () => {
        const store = toast.createStore();
        const onFinally1 = vi.fn();
        const { unwrap: unwrapHttp } = store.promise(
            Promise.resolve({ ok: false, status: 500 }),
            {
                loading: { title: "Loading..." },
                success: { title: "OK" },
                error: { title: "HTTP Error" },
                finally: onFinally1,
            },
            { id: "http-err" },
        );
        await unwrapHttp();
        expect(store.getVisibleToasts()[0]!.type).toBe("error");
        expect(store.getVisibleToasts()[0]!.title).toBe("HTTP Error");
        expect(onFinally1).toHaveBeenCalledTimes(1);

        const onFinally2 = vi.fn();
        const { unwrap: unwrapThrow } = store.promise(
            Promise.resolve("data"),
            {
                loading: { title: "Loading..." },
                success: () => {
                    throw new Error("format boom");
                },
                error: { title: "Recovered Error" },
                finally: onFinally2,
            },
            { id: "throw-fmt" },
        );
        await unwrapThrow();
        const throwRec = store
            .getVisibleToasts()
            .find((t) => t.id === "throw-fmt")!;
        expect(throwRec.type).toBe("error");
        expect(throwRec.title).toBe("Recovered Error");
        expect(onFinally2).toHaveBeenCalledTimes(1);

        const { unwrap: unwrapReplace } = store.promise(
            Promise.resolve("done"),
            {
                loading: { title: "Loading..." },
                success: () => {
                    store.remove("cb-replace");
                    store.create({
                        id: "cb-replace",
                        title: "Replacement",
                        type: "warning",
                    });
                    return { title: "Old Success" };
                },
                error: { title: "Err" },
            },
            { id: "cb-replace" },
        );
        await unwrapReplace();
        const replaced = store
            .getVisibleToasts()
            .find((t) => t.id === "cb-replace")!;
        expect(replaced.title).toBe("Replacement");
        expect(replaced.type).toBe("warning");
    });

    it("releases group pause ownership on unmount without unpausing another paused group, and preserves nested dismiss callbacks", () => {
        const store = toast.createStore();
        const g1 = createService(toast.groupMachine, {
            props: { id: "g1", store },
        });
        const g2 = createService(toast.groupMachine, {
            props: { id: "g2", store },
        });
        g1.start();
        g2.start();

        store.create({ id: "t1", title: "One" });
        g1.send({ type: "GROUP.POINTER_ENTER" });
        g2.send({ type: "GROUP.POINTER_ENTER" });
        expect(store.getVisibleToasts()[0]!.paused).toBe(true);

        // Stopping g1 releases only g1's hold; g2 still holds pause
        g1.stop();
        expect(store.getVisibleToasts()[0]!.paused).toBe(true);

        // Stopping g2 releases the last hold; new and existing toasts resume
        g2.stop();
        expect(store.getVisibleToasts()[0]!.paused).toBe(false);
        store.create({ id: "t2", title: "Two" });
        expect(store.getVisibleToasts()[0]!.paused).toBe(false);

        // Nested create inside dismiss onStatusChange is not overwritten
        store.create({
            id: "t3",
            title: "Three",
            onStatusChange({ status }) {
                if (status === "dismissing") {
                    store.create({ id: "t4", title: "Follow-up" });
                }
            },
        });
        store.dismiss("t3");
        expect(store.getVisibleToasts().some((t) => t.id === "t4")).toBe(true);
    });

    it("allows groupMachine placement prop to override store placement", () => {
        const store = toast.createStore({ placement: "bottom-end" });
        const group = createTestService(toast.group.machine, {
            id: "toaster-pos",
            store,
            placement: "top-start",
        });

        expect(toast.group.createApi(group.service).placement).toBe(
            "top-start",
        );

        group.updateProps({ id: "toaster-pos", store, placement: "top" });
        expect(toast.group.createApi(group.service).placement).toBe("top");

        group.updateProps({ id: "toaster-pos", store, placement: undefined });
        expect(toast.group.createApi(group.service).placement).toBe(
            "bottom-end",
        );

        group.stop();
    });

    it("promotes queued toasts by priority (8 highest, 1 lowest) with FIFO for ties", () => {
        const store = toast.createStore({ max: 1 });
        const initial = store.info({ id: "init", title: "Init", priority: 8 });
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual([initial]);

        store.info({ id: "low", title: "Low", priority: 2 });
        store.info({ id: "high-a", title: "High A", priority: 7 });
        store.info({ id: "default", title: "Default" }); // priority 5
        store.info({ id: "high-b", title: "High B", priority: 7 });

        // Remove init -> high-a promoted first (priority 7, arrived before high-b)
        store.remove("init");
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual(["high-a"]);

        // Remove high-a -> high-b promoted next (FIFO among equal priority 7)
        store.remove("high-a");
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual(["high-b"]);

        // Remove high-b -> default (priority 5) promoted before low (priority 2)
        store.remove("high-b");
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual(["default"]);

        store.remove("default");
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual(["low"]);
    });

    it("preempts lowest-priority visible toast when a strictly higher-priority toast arrives at max", () => {
        const store = toast.createStore({ max: 2 });
        store.info({ id: "low", title: "Low", priority: 2 });
        store.info({ id: "med", title: "Med", priority: 5 });
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual([
            "med",
            "low",
        ]);

        // Urgent toast (8) preempts "low" (2) and moves "low" back to the queue
        store.error({ id: "urgent", title: "Urgent", priority: 8 });
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual([
            "urgent",
            "med",
        ]);
        expect(store.isVisible("low")).toBe(false);

        // Removing urgent promotes "low" back from the queue
        store.remove("urgent");
        expect(store.getVisibleToasts().map((t) => t.id)).toEqual([
            "low",
            "med",
        ]);
    });

    it("clears cached heights for dismissed/removed queued toasts and preserves arrival FIFO across preemption", () => {
        const store = toast.createStore({ max: 1 });
        store.info({ id: "visible", title: "Visible", priority: 5 });
        store.info({ id: "queued", title: "Queued", priority: 2 });
        store.setHeight("queued", 120);
        expect(store.getHeight("queued")).toBe(120);

        store.dismiss("queued");
        expect(store.getHeight("queued")).toBe(0);

        // Also clears queued heights on dismiss() without id and remove()
        store.info({ id: "q2", title: "Q2", priority: 2 });
        store.setHeight("q2", 80);
        store.remove("q2");
        expect(store.getHeight("q2")).toBe(0);

        // FIFO across preemption: earlier equal-priority toast promotes before later equal-priority toast
        const store2 = toast.createStore({ max: 1 });
        store2.info({ id: "first", title: "First", priority: 4 });
        store2.info({ id: "second", title: "Second", priority: 4 });
        // Preempt "first" with higher priority
        store2.error({ id: "urgent", title: "Urgent", priority: 8 });
        expect(store2.getVisibleToasts().map((t) => t.id)).toEqual(["urgent"]);

        store2.remove("urgent");
        expect(store2.getVisibleToasts().map((t) => t.id)).toEqual(["first"]);
        store2.remove("first");
        expect(store2.getVisibleToasts().map((t) => t.id)).toEqual(["second"]);
    });
});
