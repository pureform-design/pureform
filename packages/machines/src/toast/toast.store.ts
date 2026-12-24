import type {
    ToastOptions,
    ToastPlacement,
    ToastPromiseOptions,
    ToastRecord,
    ToastStore,
    ToastStoreProps,
    ToastType,
} from "./toast.types";

let nextToastId = 0;

function normalizeOffsets(offsets: ToastStoreProps["offsets"]) {
    if (typeof offsets === "string") {
        return { left: offsets, right: offsets, top: offsets, bottom: offsets };
    }
    return {
        left: offsets?.left ?? "16px",
        right: offsets?.right ?? "16px",
        top: offsets?.top ?? "16px",
        bottom: offsets?.bottom ?? "16px",
    };
}

function defaultDuration(type: ToastType, storeDuration: number): number {
    if (type === "loading") return Number.POSITIVE_INFINITY;
    return storeDuration;
}

export function createStore<T = unknown>(
    props: ToastStoreProps = {},
): ToastStore<T> {
    const attrs = {
        placement: (props.placement ?? "bottom") as ToastPlacement,
        overlap: props.overlap ?? false,
        max: props.max ?? Number.MAX_SAFE_INTEGER,
        gap: props.gap ?? 16,
        offsets: normalizeOffsets(props.offsets),
        duration: props.duration ?? 5000,
        removeDelay: props.removeDelay ?? 200,
        pauseOnPageIdle: props.pauseOnPageIdle ?? false,
    };

    let toasts: ToastRecord<T>[] = [];
    let queue: ToastRecord<T>[] = [];
    let storePaused = false;
    const heights = new Map<string, number>();
    const promiseOwners = new Map<string, symbol>();
    const listeners = new Set<() => void>();

    const notify = () => {
        for (const listener of listeners) {
            listener();
        }
    };

    const promoteFromQueue = () => {
        while (toasts.length < attrs.max && queue.length > 0) {
            const next = queue.shift()!;
            toasts = [next, ...toasts];
            next.onStatusChange?.({ status: "visible" });
        }
    };

    const create = (options: ToastOptions<T>): string => {
        const id = options.id ?? `toast:${++nextToastId}`;
        promiseOwners.delete(id);
        if (toasts.some((t) => t.id === id) || queue.some((t) => t.id === id)) {
            update(id, options);
            return id;
        }
        const type: ToastType = options.type ?? "info";
        const record: ToastRecord<T> = {
            ...options,
            id,
            type,
            duration: options.duration ?? defaultDuration(type, attrs.duration),
            removeDelay: options.removeDelay ?? attrs.removeDelay,
            closable: options.closable ?? true,
            createdAt: Date.now(),
            dismissing: false,
            paused: storePaused,
        };
        if (toasts.length >= attrs.max) {
            queue = [...queue, record];
        } else {
            toasts = [record, ...toasts];
            record.onStatusChange?.({ status: "visible" });
        }
        notify();
        return id;
    };

    const applyUpdate = (
        prev: ToastRecord<T>,
        id: string,
        options: ToastOptions<T>,
    ): ToastRecord<T> => {
        const nextType: ToastType = options.type ?? prev.type;
        const nextDuration =
            options.duration !== undefined
                ? options.duration
                : options.type !== undefined && options.type !== prev.type
                  ? defaultDuration(nextType, attrs.duration)
                  : prev.duration;
        return {
            ...prev,
            ...options,
            id,
            type: nextType,
            duration: nextDuration,
            removeDelay: options.removeDelay ?? prev.removeDelay,
            closable: options.closable ?? prev.closable,
        };
    };

    const update = (id: string, options: ToastOptions<T>): void => {
        const idx = toasts.findIndex((t) => t.id === id);
        if (idx !== -1) {
            const next = applyUpdate(toasts[idx]!, id, options);
            toasts = toasts.map((item, i) => (i === idx ? next : item));
            notify();
            return;
        }
        const qIdx = queue.findIndex((t) => t.id === id);
        if (qIdx !== -1) {
            const next = applyUpdate(queue[qIdx]!, id, options);
            queue = queue.map((item, i) => (i === qIdx ? next : item));
            notify();
        }
    };

    const upsert = (options: ToastOptions<T>): string => {
        if (
            options.id &&
            (toasts.some((t) => t.id === options.id) ||
                queue.some((t) => t.id === options.id))
        ) {
            promiseOwners.delete(options.id);
            update(options.id, options);
            return options.id;
        }
        return create(options);
    };

    const dismiss = (id?: string): void => {
        let changed = false;
        toasts = toasts.map((item) => {
            if (id !== undefined && item.id !== id) return item;
            if (item.dismissing) return item;
            changed = true;
            item.onStatusChange?.({ status: "dismissing" });
            return { ...item, dismissing: true };
        });
        if (id === undefined) {
            if (queue.length > 0) {
                const dropped = queue;
                queue = [];
                changed = true;
                for (const item of dropped) {
                    promiseOwners.delete(item.id);
                    item.onStatusChange?.({ status: "unmounted" });
                }
            }
        } else {
            const queued = queue.find((t) => t.id === id);
            if (queued) {
                queue = queue.filter((t) => t.id !== id);
                promiseOwners.delete(id);
                queued.onStatusChange?.({ status: "unmounted" });
                changed = true;
            }
        }
        if (changed) notify();
    };

    const remove = (id?: string): void => {
        if (id === undefined) {
            if (toasts.length === 0 && queue.length === 0) return;
            const removed = [...toasts, ...queue];
            toasts = [];
            queue = [];
            heights.clear();
            promiseOwners.clear();
            for (const item of removed) {
                item.onStatusChange?.({ status: "unmounted" });
            }
            notify();
            return;
        }
        const target = toasts.find((t) => t.id === id);
        if (target) {
            toasts = toasts.filter((t) => t.id !== id);
            heights.delete(id);
            promiseOwners.delete(id);
            target.onStatusChange?.({ status: "unmounted" });
            promoteFromQueue();
            notify();
            return;
        }
        const queued = queue.find((t) => t.id === id);
        if (queued) {
            queue = queue.filter((t) => t.id !== id);
            promiseOwners.delete(id);
            queued.onStatusChange?.({ status: "unmounted" });
            notify();
        }
    };

    const pause = (id?: string): void => {
        let changed = false;
        if (id === undefined) {
            storePaused = true;
        }
        toasts = toasts.map((item) => {
            if (id !== undefined && item.id !== id) return item;
            if (item.paused) return item;
            changed = true;
            return { ...item, paused: true };
        });
        queue = queue.map((item) => {
            if (id !== undefined && item.id !== id) return item;
            if (item.paused) return item;
            changed = true;
            return { ...item, paused: true };
        });
        if (changed) notify();
    };

    const resume = (id?: string): void => {
        let changed = false;
        if (id === undefined) {
            storePaused = false;
        }
        toasts = toasts.map((item) => {
            if (id !== undefined && item.id !== id) return item;
            if (!item.paused) return item;
            changed = true;
            return { ...item, paused: false };
        });
        queue = queue.map((item) => {
            if (id !== undefined && item.id !== id) return item;
            if (!item.paused) return item;
            changed = true;
            return { ...item, paused: false };
        });
        if (changed) notify();
    };

    const createTyped =
        (type: ToastType) =>
        (options: ToastOptions<T>): string =>
            create({ ...options, type });

    const promise = <V>(
        input: Promise<V> | (() => Promise<V>),
        options: ToastPromiseOptions<V, T>,
        shared?: ToastOptions<T>,
    ): { readonly id: string; unwrap(): Promise<V> } => {
        const id = create({
            ...shared,
            ...options.loading,
            type: "loading",
        });
        const owner = Symbol("toast-promise");
        promiseOwners.set(id, owner);
        const p = typeof input === "function" ? input() : input;
        const result = p.then(
            (data) => {
                if (promiseOwners.get(id) === owner) {
                    promiseOwners.delete(id);
                    const resolved =
                        typeof options.success === "function"
                            ? options.success(data)
                            : options.success;
                    update(id, { ...shared, ...resolved, type: "success" });
                }
                options.finally?.();
                return data;
            },
            (err) => {
                if (promiseOwners.get(id) === owner) {
                    promiseOwners.delete(id);
                    const resolved =
                        typeof options.error === "function"
                            ? options.error(err)
                            : options.error;
                    update(id, { ...shared, ...resolved, type: "error" });
                }
                options.finally?.();
                throw err;
            },
        );
        return { id, unwrap: () => result };
    };

    return {
        attrs,
        getVisibleToasts: () => toasts,
        getCount: () => toasts.length,
        isVisible: (id: string) => toasts.some((t) => t.id === id),
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        create,
        upsert,
        update,
        dismiss,
        remove,
        pause,
        resume,
        success: createTyped("success"),
        error: createTyped("error"),
        warning: createTyped("warning"),
        info: createTyped("info"),
        loading: createTyped("loading"),
        promise,
        setHeight(id: string, height: number) {
            if (heights.get(id) === height) return;
            heights.set(id, height);
            notify();
        },
        getHeight(id: string) {
            return heights.get(id) ?? 0;
        },
    };
}
