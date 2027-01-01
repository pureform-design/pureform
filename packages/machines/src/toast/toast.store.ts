import type {
    ToastOptions,
    ToastPlacement,
    ToastPriority,
    ToastPromiseOptions,
    ToastRecord,
    ToastStore,
    ToastStoreProps,
    ToastType,
} from "./toast.types";

const DEFAULT_PRIORITY: ToastPriority = 5;

function normalizePriority(priority?: number): ToastPriority {
    if (priority === undefined || !Number.isFinite(priority)) {
        return DEFAULT_PRIORITY;
    }
    const clamped = Math.min(8, Math.max(1, Math.round(priority)));
    return clamped as ToastPriority;
}

/** Inserts `record` into `queue` keeping descending priority and FIFO order for equal priorities. */
function enqueueByPriority<T>(
    queue: ToastRecord<T>[],
    record: ToastRecord<T>,
    arrivalSeq: ReadonlyMap<string, number>,
): ToastRecord<T>[] {
    const next = [...queue];
    const recordSeq = arrivalSeq.get(record.id) ?? Number.POSITIVE_INFINITY;
    let insertAt = next.length;
    for (let i = 0; i < next.length; i++) {
        const entry = next[i]!;
        const entrySeq = arrivalSeq.get(entry.id) ?? Number.POSITIVE_INFINITY;
        if (
            record.priority > entry.priority ||
            (record.priority === entry.priority && recordSeq < entrySeq)
        ) {
            insertAt = i;
            break;
        }
    }
    next.splice(insertAt, 0, record);
    return next;
}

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

function isFailedHttpResponse(data: unknown): boolean {
    return (
        typeof data === "object" &&
        data !== null &&
        "ok" in data &&
        (data as { ok: unknown }).ok === false
    );
}

const MANUAL_PAUSE_OWNER = Symbol("toast-manual-pause");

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
        pauseOnPageIdle: props.pauseOnPageIdle ?? true,
    };

    let toasts: ToastRecord<T>[] = [];
    let queue: ToastRecord<T>[] = [];
    let storePaused = false;
    const pauseOwners = new Set<symbol>();
    const heights = new Map<string, number>();
    const arrivalSeq = new Map<string, number>();
    let nextArrivalSeq = 0;
    const dismissedIds = new Set<string>();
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
        dismissedIds.delete(id);
        arrivalSeq.set(id, ++nextArrivalSeq);
        const type: ToastType = options.type ?? "info";
        const priority = normalizePriority(options.priority);
        const record: ToastRecord<T> = {
            ...options,
            id,
            type,
            duration: options.duration ?? defaultDuration(type, attrs.duration),
            removeDelay: options.removeDelay ?? attrs.removeDelay,
            closable: options.closable ?? true,
            priority,
            createdAt: Date.now(),
            dismissing: false,
            paused: storePaused,
        };
        if (toasts.length >= attrs.max) {
            // Find the lowest-priority (and oldest among ties) non-dismissing visible toast.
            let lowestIdx = -1;
            let lowestPriority = record.priority;
            for (let i = toasts.length - 1; i >= 0; i--) {
                const candidate = toasts[i]!;
                if (candidate.dismissing) continue;
                if (candidate.priority < lowestPriority) {
                    lowestPriority = candidate.priority;
                    lowestIdx = i;
                }
            }
            if (lowestIdx !== -1) {
                const evicted = toasts[lowestIdx]!;
                toasts = [
                    record,
                    ...toasts.filter((_, index) => index !== lowestIdx),
                ];
                queue = enqueueByPriority(queue, evicted, arrivalSeq);
                record.onStatusChange?.({ status: "visible" });
            } else {
                queue = enqueueByPriority(queue, record, arrivalSeq);
            }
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
            priority:
                options.priority !== undefined
                    ? normalizePriority(options.priority)
                    : prev.priority,
        };
    };

    const update = (
        id: string,
        optionsOrFn:
            | ToastOptions<T>
            | ((prev: ToastRecord<T>) => ToastOptions<T>),
    ): void => {
        const idx = toasts.findIndex((t) => t.id === id);
        if (idx !== -1) {
            const prev = toasts[idx]!;
            const options =
                typeof optionsOrFn === "function"
                    ? optionsOrFn(prev)
                    : optionsOrFn;
            const next = applyUpdate(prev, id, options);
            toasts = toasts.map((item, i) => (i === idx ? next : item));
            notify();
            return;
        }
        const qIdx = queue.findIndex((t) => t.id === id);
        if (qIdx !== -1) {
            const prev = queue[qIdx]!;
            const options =
                typeof optionsOrFn === "function"
                    ? optionsOrFn(prev)
                    : optionsOrFn;
            const next = applyUpdate(prev, id, options);
            if (next.priority !== prev.priority) {
                const without = queue.filter((_, i) => i !== qIdx);
                queue = enqueueByPriority(without, next, arrivalSeq);
            } else {
                queue = queue.map((item, i) => (i === qIdx ? next : item));
            }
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
        const dismissingRecords: ToastRecord<T>[] = [];
        const droppedRecords: ToastRecord<T>[] = [];
        toasts = toasts.map((item) => {
            if (id !== undefined && item.id !== id) return item;
            if (item.dismissing) return item;
            changed = true;
            dismissedIds.add(item.id);
            dismissingRecords.push(item);
            return { ...item, dismissing: true };
        });
        if (id === undefined) {
            if (queue.length > 0) {
                droppedRecords.push(...queue);
                queue = [];
                changed = true;
                for (const item of droppedRecords) {
                    dismissedIds.add(item.id);
                    heights.delete(item.id);
                    arrivalSeq.delete(item.id);
                    promiseOwners.delete(item.id);
                }
            }
        } else {
            const queued = queue.find((t) => t.id === id);
            if (queued) {
                queue = queue.filter((t) => t.id !== id);
                dismissedIds.add(id);
                heights.delete(id);
                arrivalSeq.delete(id);
                promiseOwners.delete(id);
                droppedRecords.push(queued);
                changed = true;
            }
        }
        if (changed) {
            notify();
            for (const item of dismissingRecords) {
                item.onStatusChange?.({ status: "dismissing" });
            }
            for (const item of droppedRecords) {
                item.onStatusChange?.({ status: "unmounted" });
            }
        }
    };

    const remove = (id?: string): void => {
        if (id === undefined) {
            if (toasts.length === 0 && queue.length === 0) return;
            const removed = [...toasts, ...queue];
            toasts = [];
            queue = [];
            heights.clear();
            arrivalSeq.clear();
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
            arrivalSeq.delete(id);
            promiseOwners.delete(id);
            target.onStatusChange?.({ status: "unmounted" });
            promoteFromQueue();
            notify();
            return;
        }
        const queued = queue.find((t) => t.id === id);
        if (queued) {
            queue = queue.filter((t) => t.id !== id);
            heights.delete(id);
            arrivalSeq.delete(id);
            promiseOwners.delete(id);
            queued.onStatusChange?.({ status: "unmounted" });
            notify();
        }
    };

    const setPausedState = (paused: boolean, id?: string): void => {
        let changed = false;
        toasts = toasts.map((item) => {
            if (id !== undefined && item.id !== id) return item;
            if (item.paused === paused) return item;
            changed = true;
            return { ...item, paused };
        });
        queue = queue.map((item) => {
            if (id !== undefined && item.id !== id) return item;
            if (item.paused === paused) return item;
            changed = true;
            return { ...item, paused };
        });
        if (changed) notify();
    };

    const acquirePause = (owner: symbol): void => {
        pauseOwners.add(owner);
        storePaused = true;
        setPausedState(true);
    };

    const releasePause = (owner: symbol): void => {
        if (!pauseOwners.delete(owner)) return;
        if (pauseOwners.size === 0) {
            storePaused = false;
            setPausedState(false);
        }
    };

    const pause = (id?: string): void => {
        if (id === undefined) {
            acquirePause(MANUAL_PAUSE_OWNER);
            return;
        }
        setPausedState(true, id);
    };

    const resume = (id?: string): void => {
        if (id === undefined) {
            pauseOwners.delete(MANUAL_PAUSE_OWNER);
            if (pauseOwners.size === 0) {
                storePaused = false;
                setPausedState(false);
            }
            return;
        }
        setPausedState(false, id);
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

        const settleError = (err: unknown) => {
            if (promiseOwners.get(id) !== owner) return;
            if (options.error === undefined) {
                promiseOwners.delete(id);
                dismiss(id);
                return;
            }
            const resolved =
                typeof options.error === "function"
                    ? options.error(err)
                    : options.error;
            if (promiseOwners.get(id) === owner) {
                promiseOwners.delete(id);
                update(id, {
                    ...shared,
                    ...resolved,
                    type: resolved.type ?? "error",
                });
            }
        };

        const p = typeof input === "function" ? input() : input;
        const result = p.then(
            (data) => {
                try {
                    if (promiseOwners.get(id) === owner) {
                        if (isFailedHttpResponse(data)) {
                            settleError(data);
                        } else if (
                            options.success === undefined &&
                            options.warning === undefined
                        ) {
                            promiseOwners.delete(id);
                            dismiss(id);
                        } else {
                            try {
                                const branch =
                                    options.success ?? options.warning;
                                const defaultBranchType: ToastType =
                                    options.success !== undefined
                                        ? "success"
                                        : "warning";
                                const resolved =
                                    typeof branch === "function"
                                        ? branch(data)
                                        : branch!;
                                if (promiseOwners.get(id) === owner) {
                                    promiseOwners.delete(id);
                                    update(id, {
                                        ...shared,
                                        ...resolved,
                                        type:
                                            resolved.type ?? defaultBranchType,
                                    });
                                }
                            } catch (formatterErr) {
                                settleError(formatterErr);
                            }
                        }
                    }
                } finally {
                    options.finally?.();
                }
                return data;
            },
            (err) => {
                try {
                    settleError(err);
                } finally {
                    options.finally?.();
                }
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
        isDismissed: (id: string) => dismissedIds.has(id),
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
        acquirePause,
        releasePause,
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
