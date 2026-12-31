import { createService } from "@pureform/fsm-core";
import { describe, expect, it, vi } from "vitest";

import { createApi, machine } from "./index";

describe("clipboard machine", () => {
    it("transitions to copied after write succeeds and resets after timeout", () => {
        let scheduled: (() => void) | undefined;
        const onStatusChange = vi.fn();
        const copy = vi.fn();
        const service = createService(machine, {
            props: {
                id: "cb",
                value: "secret-token",
                timeout: 1500,
                copy,
                onStatusChange,
            },
            host: {
                timer: {
                    now: () => 0,
                    setTimeout(fn) {
                        scheduled = fn;
                        return () => {
                            scheduled = undefined;
                        };
                    },
                    setInterval() {
                        return () => {};
                    },
                },
            },
        });
        service.start();

        expect(createApi(service).copied).toBe(false);
        createApi(service).copy();
        expect(copy).toHaveBeenCalledWith("secret-token");
        expect(createApi(service).copied).toBe(true);
        expect(onStatusChange).toHaveBeenLastCalledWith({ copied: true });

        scheduled?.();
        expect(createApi(service).copied).toBe(false);
        expect(onStatusChange).toHaveBeenLastCalledWith({ copied: false });

        service.stop();
    });

    it("stays idle and calls onCopyError when copy rejects", async () => {
        const onCopyError = vi.fn();
        const onStatusChange = vi.fn();
        const service = createService(machine, {
            props: {
                id: "cb",
                value: "token",
                copy: () => Promise.reject(new Error("denied")),
                onCopyError,
                onStatusChange,
            },
        });
        service.start();

        createApi(service).copy();
        await Promise.resolve();
        await Promise.resolve();

        expect(createApi(service).copied).toBe(false);
        expect(onStatusChange).not.toHaveBeenCalled();
        expect(onCopyError).toHaveBeenCalledWith({
            value: "token",
            error: expect.objectContaining({ message: "denied" }),
        });

        service.stop();
    });

    it("ignores an in-flight copy promise settled after stop and restart", async () => {
        let resolveCopy!: () => void;
        const onStatusChange = vi.fn();
        const service = createService(machine, {
            props: {
                id: "cb",
                value: "token",
                copy: () =>
                    new Promise<void>((resolve) => {
                        resolveCopy = resolve;
                    }),
                onStatusChange,
            },
        });
        service.start();

        createApi(service).copy();
        service.stop();
        service.start();

        resolveCopy();
        await Promise.resolve();
        await Promise.resolve();

        expect(createApi(service).copied).toBe(false);
        expect(onStatusChange).not.toHaveBeenCalled();

        service.stop();
    });

    it("reports the captured value when a pending copy rejects after setValue", async () => {
        let rejectCopy!: (error: unknown) => void;
        const onCopyError = vi.fn();
        const service = createService(machine, {
            props: {
                id: "cb",
                value: "A",
                copy: () =>
                    new Promise<void>((_resolve, reject) => {
                        rejectCopy = reject;
                    }),
                onCopyError,
            },
        });
        service.start();

        createApi(service).copy();
        createApi(service).setValue("B");

        const error = new Error("denied");
        rejectCopy(error);
        await Promise.resolve();
        await Promise.resolve();

        expect(onCopyError).toHaveBeenCalledWith({ value: "A", error });

        service.stop();
    });

    it("accepts custom input and label element ids", () => {
        const service = createService(machine, {
            props: {
                id: "cb-ids",
                ids: {
                    input: "custom-input",
                    label: "custom-label",
                },
            },
        });
        service.start();
        expect(service.prop("ids")?.input).toBe("custom-input");
        expect(service.prop("ids")?.label).toBe("custom-label");
        service.stop();
    });
});
