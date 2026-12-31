import { createMachine } from "@pureform/fsm-core";

import type {
    FileAccept,
    FileError,
    FileRejection,
    FileUploadProps,
    FileUploadSchema,
} from "./file-upload.types";

const SIZE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

export function formatFileSize(bytes: number, locale?: string): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    let value = bytes;
    let unitIndex = 0;
    while (value >= 1000 && unitIndex < SIZE_UNITS.length - 1) {
        value /= 1000;
        unitIndex += 1;
    }
    const formatter = new Intl.NumberFormat(locale, {
        maximumFractionDigits: unitIndex === 0 ? 0 : 1,
    });
    return `${formatter.format(value)} ${SIZE_UNITS[unitIndex]}`;
}

export function normalizeAcceptAttr(
    accept: FileAccept | undefined,
): string | undefined {
    if (accept === undefined) return undefined;
    if (typeof accept === "string") return accept;
    if (Array.isArray(accept)) return accept.join(",");
    return Object.entries(accept)
        .flatMap(([mime, exts]) => [mime, ...exts])
        .join(",");
}

function parseAcceptTokens(accept: FileAccept | undefined): string[] {
    const attr = normalizeAcceptAttr(accept);
    if (!attr) return [];
    return attr
        .split(",")
        .map((token) => token.trim().toLowerCase())
        .filter(Boolean);
}

function matchesAccept(file: File, tokens: string[]): boolean {
    if (tokens.length === 0) return true;
    const fileName = file.name.toLowerCase();
    const mimeType = file.type.toLowerCase();
    return tokens.some((token) => {
        if (token === "*" || token === "*/*") return true;
        if (token.startsWith(".")) {
            return fileName.endsWith(token);
        }
        if (token.endsWith("/*")) {
            const prefix = token.slice(0, -1);
            return mimeType.startsWith(prefix);
        }
        return mimeType === token;
    });
}

function sameFile(a: File, b: File): boolean {
    return (
        a === b ||
        (a.name === b.name &&
            a.size === b.size &&
            a.lastModified === b.lastModified)
    );
}

function partitionFiles(
    incoming: File[],
    currentAccepted: File[],
    currentRejected: FileRejection[],
    props: {
        readonly accept: FileAccept | undefined;
        readonly maxFiles: number;
        readonly maxFileSize: number;
        readonly minFileSize: number;
        readonly validate: FileUploadProps["validate"];
    },
): {
    readonly accepted: File[];
    readonly rejected: FileRejection[];
    readonly newlyAccepted: File[];
    readonly newlyRejected: FileRejection[];
} {
    const acceptTokens = parseAcceptTokens(props.accept);
    const multiple = props.maxFiles > 1;
    const accepted = multiple ? [...currentAccepted] : [];
    const rejected: FileRejection[] = [];
    const newlyAccepted: File[] = [];
    const newlyRejected: FileRejection[] = [];

    for (const file of incoming) {
        const errors: FileError[] = [];

        if (!matchesAccept(file, acceptTokens)) {
            errors.push("FILE_INVALID_TYPE");
        }
        if (file.size > props.maxFileSize) {
            errors.push("FILE_TOO_LARGE");
        }
        if (file.size < props.minFileSize) {
            errors.push("FILE_TOO_SMALL");
        }
        if (multiple && accepted.some((existing) => sameFile(existing, file))) {
            errors.push("FILE_EXISTS");
        }
        if (props.validate) {
            const custom = props.validate(file, {
                acceptedFiles: accepted,
                rejectedFiles: [...currentRejected, ...rejected],
            });
            if (custom && custom.length > 0) {
                errors.push(...custom);
            }
        }
        if (accepted.length >= props.maxFiles) {
            errors.push("TOO_MANY_FILES");
        }

        if (errors.length > 0) {
            const rejection: FileRejection = { file, errors };
            rejected.push(rejection);
            newlyRejected.push(rejection);
        } else {
            accepted.push(file);
            newlyAccepted.push(file);
        }
    }

    const finalAccepted =
        !multiple && newlyAccepted.length === 0
            ? [...currentAccepted]
            : accepted;

    return {
        accepted: finalAccepted,
        rejected,
        newlyAccepted,
        newlyRejected,
    };
}

export const machine = createMachine<FileUploadSchema>({
    props({ props }) {
        return {
            id: "",
            dir: "ltr",
            allowDrop: true,
            maxFiles: 1,
            maxFileSize: Number.POSITIVE_INFINITY,
            minFileSize: 0,
            preventDocumentDrop: true,
            ...props,
        };
    },

    exit: ["dispose"],

    refs({ prop }) {
        return {
            initialFiles: prop("defaultAcceptedFiles") ?? [],
            onDispose: null,
            transformGeneration: 0,
            pendingTransforms: 0,
            transformChain: null,
        };
    },

    context({ bindable, prop }) {
        return {
            acceptedFiles: bindable<File[]>(() => ({
                defaultValue: prop("defaultAcceptedFiles") ?? [],
                value: prop("acceptedFiles"),
            })),
            rejectedFiles: bindable<FileRejection[]>(() => ({
                defaultValue: [],
            })),
            transforming: bindable<boolean>(() => ({
                defaultValue: false,
            })),
        };
    },

    initialState() {
        return "idle";
    },

    on: {
        "FILES.SET": {
            actions: ["setFiles"],
        },
        "FILES.RESET": {
            actions: ["resetFiles"],
        },
        "FILES.ADD": {
            guard: "isInteractive",
            actions: ["addFiles"],
        },
        "FILES.TRANSFORM.COMPLETE": {
            actions: ["completeTransform"],
        },
        "FILES.TRANSFORM.ERROR": {
            actions: ["failTransform"],
        },
        "FILES.CLEAR": {
            actions: ["clearFiles"],
        },
        "REJECTED_FILES.CLEAR": {
            actions: ["clearRejectedFiles"],
        },
        "FILE.DELETE": {
            guard: "isInteractive",
            actions: ["deleteFile"],
        },
    },

    states: {
        idle: {
            on: {
                "DROPZONE.FOCUS": {
                    guard: "isInteractive",
                    target: "focused",
                },
                "DROPZONE.DRAG_OVER": {
                    guard: "canDrop",
                    target: "dragging",
                },
                "DROPZONE.DROP": {
                    guard: "canDrop",
                    target: "idle",
                    actions: ["addFiles"],
                },
            },
        },

        focused: {
            on: {
                "DROPZONE.BLUR": {
                    target: "idle",
                },
                "DROPZONE.DRAG_OVER": {
                    guard: "canDrop",
                    target: "dragging",
                },
                "DROPZONE.DROP": {
                    guard: "canDrop",
                    target: "focused",
                    actions: ["addFiles"],
                },
            },
        },

        dragging: {
            on: {
                "DROPZONE.DRAG_LEAVE": {
                    target: "idle",
                },
                "DROPZONE.DROP": {
                    guard: "canDrop",
                    target: "idle",
                    actions: ["addFiles"],
                },
                "DROPZONE.BLUR": {
                    target: "idle",
                },
            },
        },
    },

    implementations: {
        effects: {},
        guards: {
            isInteractive({ prop }) {
                return !prop("disabled") && !prop("readOnly");
            },
            canDrop({ prop }) {
                return (
                    !prop("disabled") &&
                    !prop("readOnly") &&
                    prop("allowDrop") !== false
                );
            },
        },

        actions: {
            setFiles({ context, prop, refs, send, event }) {
                if (event.type !== "FILES.SET") return;
                const generation = refs.get("transformGeneration") + 1;
                refs.set("transformGeneration", generation);
                refs.set("pendingTransforms", 0);
                refs.set("transformChain", null);
                context.set("transforming", false);

                const transformFiles = prop("transformFiles");
                if (transformFiles && event.files.length > 0) {
                    refs.set("pendingTransforms", 1);
                    context.set("transforming", true);
                    let rawWork: Promise<File[]>;
                    try {
                        rawWork = Promise.resolve(transformFiles(event.files));
                    } catch (error) {
                        rawWork = Promise.reject(error);
                    }
                    let done!: () => void;
                    const nextChain = new Promise<void>((resolve) => {
                        done = resolve;
                    });
                    void rawWork.then(
                        (files) => {
                            try {
                                send({
                                    type: "FILES.TRANSFORM.COMPLETE",
                                    files,
                                    mode: "set",
                                    generation,
                                });
                            } finally {
                                done();
                            }
                        },
                        () => {
                            try {
                                send({
                                    type: "FILES.TRANSFORM.ERROR",
                                    generation,
                                });
                            } finally {
                                done();
                            }
                        },
                    );
                    refs.set("transformChain", nextChain);
                    return;
                }
                const prevAccepted = context.get("acceptedFiles");
                const prevRejected = context.get("rejectedFiles");
                const maxFiles = prop("maxFiles") ?? 1;
                const result = partitionFiles(event.files, [], [], {
                    accept: prop("accept"),
                    maxFiles,
                    maxFileSize:
                        prop("maxFileSize") ?? Number.POSITIVE_INFINITY,
                    minFileSize: prop("minFileSize") ?? 0,
                    validate: prop("validate"),
                });
                const acceptedFiles = result.accepted;
                const rejectedFiles = result.rejected;
                const unchanged =
                    prevAccepted.length === acceptedFiles.length &&
                    prevAccepted.every((file, index) =>
                        sameFile(file, acceptedFiles[index]!),
                    ) &&
                    prevRejected.length === rejectedFiles.length &&
                    prevRejected.every((entry, index) => {
                        const next = rejectedFiles[index]!;
                        return (
                            sameFile(entry.file, next.file) &&
                            entry.errors.length === next.errors.length &&
                            entry.errors.every(
                                (error, errorIndex) =>
                                    error === next.errors[errorIndex],
                            )
                        );
                    });
                if (unchanged) return;
                context.set("acceptedFiles", acceptedFiles);
                context.set("rejectedFiles", rejectedFiles);
                if (result.newlyAccepted.length > 0) {
                    prop("onFileAccept")?.({ files: result.newlyAccepted });
                }
                if (result.newlyRejected.length > 0) {
                    prop("onFileReject")?.({ files: result.newlyRejected });
                }
                prop("onFileChange")?.({ acceptedFiles, rejectedFiles });
            },

            resetFiles({ context, prop, refs, event }) {
                if (event.type !== "FILES.RESET") return;
                refs.set(
                    "transformGeneration",
                    refs.get("transformGeneration") + 1,
                );
                refs.set("pendingTransforms", 0);
                refs.set("transformChain", null);
                context.set("transforming", false);
                const prevAccepted = context.get("acceptedFiles");
                const prevRejected = context.get("rejectedFiles");
                const nextAccepted = [...event.files];
                const unchanged =
                    prevRejected.length === 0 &&
                    prevAccepted.length === nextAccepted.length &&
                    prevAccepted.every((file, index) =>
                        sameFile(file, nextAccepted[index]!),
                    );
                if (unchanged) return;
                context.set("acceptedFiles", nextAccepted);
                context.set("rejectedFiles", []);
                prop("onFileChange")?.({
                    acceptedFiles: nextAccepted,
                    rejectedFiles: [],
                });
            },

            addFiles({ context, prop, refs, send, event }) {
                if (
                    event.type !== "FILES.ADD" &&
                    event.type !== "DROPZONE.DROP"
                ) {
                    return;
                }
                const transformFiles = prop("transformFiles");
                if (transformFiles && event.files.length > 0) {
                    const generation = refs.get("transformGeneration");
                    refs.set(
                        "pendingTransforms",
                        refs.get("pendingTransforms") + 1,
                    );
                    context.set("transforming", true);
                    let rawWork: Promise<File[]>;
                    try {
                        rawWork = Promise.resolve(transformFiles(event.files));
                    } catch (error) {
                        rawWork = Promise.reject(error);
                    }
                    let done!: () => void;
                    const nextChain = new Promise<void>((resolve) => {
                        done = resolve;
                    });
                    const prevChain = refs.get("transformChain");
                    if (prevChain) {
                        const settled = rawWork.then(
                            (files) => ({ ok: true as const, files }),
                            () => ({ ok: false as const }),
                        );
                        void prevChain
                            .then(() => settled)
                            .then((outcome) => {
                                try {
                                    if (outcome.ok) {
                                        send({
                                            type: "FILES.TRANSFORM.COMPLETE",
                                            files: outcome.files,
                                            mode: "add",
                                            generation,
                                        });
                                    } else {
                                        send({
                                            type: "FILES.TRANSFORM.ERROR",
                                            generation,
                                        });
                                    }
                                } finally {
                                    done();
                                }
                            });
                    } else {
                        void rawWork.then(
                            (files) => {
                                try {
                                    send({
                                        type: "FILES.TRANSFORM.COMPLETE",
                                        files,
                                        mode: "add",
                                        generation,
                                    });
                                } finally {
                                    done();
                                }
                            },
                            () => {
                                try {
                                    send({
                                        type: "FILES.TRANSFORM.ERROR",
                                        generation,
                                    });
                                } finally {
                                    done();
                                }
                            },
                        );
                    }
                    refs.set("transformChain", nextChain);
                    return;
                }
                const maxFiles = prop("maxFiles") ?? 1;
                const result = partitionFiles(
                    event.files,
                    context.get("acceptedFiles"),
                    context.get("rejectedFiles"),
                    {
                        accept: prop("accept"),
                        maxFiles,
                        maxFileSize:
                            prop("maxFileSize") ?? Number.POSITIVE_INFINITY,
                        minFileSize: prop("minFileSize") ?? 0,
                        validate: prop("validate"),
                    },
                );

                context.set("acceptedFiles", result.accepted);
                context.set("rejectedFiles", result.rejected);

                if (result.newlyAccepted.length > 0) {
                    prop("onFileAccept")?.({ files: result.newlyAccepted });
                }
                if (result.newlyRejected.length > 0) {
                    prop("onFileReject")?.({ files: result.newlyRejected });
                }
                prop("onFileChange")?.({
                    acceptedFiles: result.accepted,
                    rejectedFiles: result.rejected,
                });
            },

            completeTransform({ context, prop, refs, event }) {
                if (event.type !== "FILES.TRANSFORM.COMPLETE") return;
                if (event.generation !== refs.get("transformGeneration")) {
                    return;
                }
                const remaining = Math.max(
                    0,
                    refs.get("pendingTransforms") - 1,
                );
                refs.set("pendingTransforms", remaining);
                if (remaining === 0) {
                    refs.set("transformChain", null);
                    context.set("transforming", false);
                }
                const maxFiles = prop("maxFiles") ?? 1;
                const baseAccepted =
                    event.mode === "set" ? [] : context.get("acceptedFiles");
                const baseRejected =
                    event.mode === "set" ? [] : context.get("rejectedFiles");
                const result = partitionFiles(
                    event.files,
                    baseAccepted,
                    baseRejected,
                    {
                        accept: prop("accept"),
                        maxFiles,
                        maxFileSize:
                            prop("maxFileSize") ?? Number.POSITIVE_INFINITY,
                        minFileSize: prop("minFileSize") ?? 0,
                        validate: prop("validate"),
                    },
                );

                context.set("acceptedFiles", result.accepted);
                context.set("rejectedFiles", result.rejected);

                if (result.newlyAccepted.length > 0) {
                    prop("onFileAccept")?.({ files: result.newlyAccepted });
                }
                if (result.newlyRejected.length > 0) {
                    prop("onFileReject")?.({ files: result.newlyRejected });
                }
                prop("onFileChange")?.({
                    acceptedFiles: result.accepted,
                    rejectedFiles: result.rejected,
                });
            },

            failTransform({ context, refs, event }) {
                if (event.type !== "FILES.TRANSFORM.ERROR") return;
                if (event.generation !== refs.get("transformGeneration")) {
                    return;
                }
                const remaining = Math.max(
                    0,
                    refs.get("pendingTransforms") - 1,
                );
                refs.set("pendingTransforms", remaining);
                if (remaining === 0) {
                    refs.set("transformChain", null);
                    context.set("transforming", false);
                }
            },

            clearFiles({ context, prop, refs }) {
                refs.set(
                    "transformGeneration",
                    refs.get("transformGeneration") + 1,
                );
                refs.set("pendingTransforms", 0);
                refs.set("transformChain", null);
                context.set("transforming", false);
                context.set("acceptedFiles", []);
                context.set("rejectedFiles", []);
                prop("onFileChange")?.({
                    acceptedFiles: [],
                    rejectedFiles: [],
                });
            },

            clearRejectedFiles({ context, prop }) {
                context.set("rejectedFiles", []);
                prop("onFileChange")?.({
                    acceptedFiles: context.get("acceptedFiles"),
                    rejectedFiles: [],
                });
            },

            deleteFile({ context, prop, event }) {
                if (event.type !== "FILE.DELETE") return;
                const type = event.itemType ?? "accepted";
                let acceptedFiles = context.get("acceptedFiles");
                let rejectedFiles = context.get("rejectedFiles");
                if (type === "rejected") {
                    rejectedFiles = rejectedFiles.filter(
                        (entry) => entry.file !== event.file,
                    );
                    context.set("rejectedFiles", rejectedFiles);
                } else {
                    acceptedFiles = acceptedFiles.filter(
                        (file) => file !== event.file,
                    );
                    context.set("acceptedFiles", acceptedFiles);
                }
                prop("onFileChange")?.({ acceptedFiles, rejectedFiles });
            },

            dispose({ context, refs }) {
                refs.set(
                    "transformGeneration",
                    refs.get("transformGeneration") + 1,
                );
                refs.set("pendingTransforms", 0);
                refs.set("transformChain", null);
                context.set("transforming", false);
                refs.get("onDispose")?.();
            },
        },
    },
});
