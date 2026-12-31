import { createTestMachine } from "@pureform/fsm-core/testing";
import { describe, expect, it, vi } from "vitest";

import { connect, formatFileSize, machine } from ".";

const makeFile = (name: string, size = 10, type = "text/plain") =>
    new File([new Uint8Array(size)], name, { type });

describe("file-upload machine", () => {
    it("accepts valid files and rejects invalid type, size, and excess count", () => {
        const onFileChange = vi.fn();
        const onFileAccept = vi.fn();
        const onFileReject = vi.fn();
        const t = createTestMachine(machine, {
            id: "fu",
            accept: ["image/*", ".pdf"],
            maxFiles: 2,
            maxFileSize: 100,
            minFileSize: 5,
            onFileChange,
            onFileAccept,
            onFileReject,
        });

        const img = makeFile("photo.png", 20, "image/png");
        const pdf = makeFile("doc.pdf", 20, "application/pdf");
        const tooBig = makeFile("huge.png", 200, "image/png");
        const wrongType = makeFile("notes.txt", 20, "text/plain");
        const extra = makeFile("extra.png", 20, "image/png");

        t.service.send({
            type: "FILES.ADD",
            files: [img, tooBig, wrongType, pdf, extra],
        });

        const api = connect(t.service);
        expect(api.acceptedFiles).toEqual([img, pdf]);
        expect(api.rejectedFiles).toHaveLength(3);
        expect(api.rejectedFiles[0]?.errors).toContain("FILE_TOO_LARGE");
        expect(api.rejectedFiles[1]?.errors).toContain("FILE_INVALID_TYPE");
        expect(api.rejectedFiles[2]?.errors).toContain("TOO_MANY_FILES");
        expect(onFileAccept).toHaveBeenCalledWith({ files: [img, pdf] });
        expect(onFileReject).toHaveBeenCalledTimes(1);
        expect(onFileChange).toHaveBeenCalledTimes(1);

        api.deleteFile(img);
        expect(connect(t.service).acceptedFiles).toEqual([pdf]);

        api.clearFiles();
        expect(connect(t.service).acceptedFiles).toEqual([]);
        expect(connect(t.service).rejectedFiles).toEqual([]);

        t.service.stop();
    });

    it("tracks dragging state and drops files when allowDrop is true", () => {
        const t = createTestMachine(machine, {
            id: "drag",
            maxFiles: 2,
        });

        t.service.send({ type: "DROPZONE.DRAG_OVER" });
        expect(connect(t.service).dragging).toBe(true);

        const f = makeFile("a.txt", 10);
        t.service.send({ type: "DROPZONE.DROP", files: [f] });
        expect(connect(t.service).dragging).toBe(false);
        expect(connect(t.service).acceptedFiles).toEqual([f]);

        t.service.stop();
    });

    it("formats file sizes", () => {
        expect(formatFileSize(0)).toBe("0 B");
        expect(formatFileSize(512)).toBe("512 B");
        expect(formatFileSize(1500)).toBe("1.5 KB");
    });

    it("preserves existing selected file when single-file replacement is rejected and replaces on valid selection", () => {
        const onFileAccept = vi.fn();
        const onFileReject = vi.fn();
        const onFileChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "single-replace",
            maxFiles: 1,
            maxFileSize: 50,
            onFileAccept,
            onFileReject,
            onFileChange,
        });

        const valid1 = makeFile("valid1.txt", 20);
        const tooBig = makeFile("huge.txt", 200);
        const valid2 = makeFile("valid2.txt", 30);

        t.service.send({ type: "FILES.ADD", files: [valid1] });
        expect(connect(t.service).acceptedFiles).toEqual([valid1]);
        expect(connect(t.service).rejectedFiles).toEqual([]);

        onFileAccept.mockClear();
        onFileReject.mockClear();
        onFileChange.mockClear();

        t.service.send({ type: "FILES.ADD", files: [tooBig] });
        expect(connect(t.service).acceptedFiles).toEqual([valid1]);
        expect(connect(t.service).rejectedFiles).toEqual([
            { file: tooBig, errors: ["FILE_TOO_LARGE"] },
        ]);
        expect(onFileAccept).not.toHaveBeenCalled();
        expect(onFileReject).toHaveBeenCalledWith({
            files: [{ file: tooBig, errors: ["FILE_TOO_LARGE"] }],
        });
        expect(onFileChange).toHaveBeenCalledWith({
            acceptedFiles: [valid1],
            rejectedFiles: [{ file: tooBig, errors: ["FILE_TOO_LARGE"] }],
        });

        t.service.send({ type: "FILES.ADD", files: [valid2] });
        expect(connect(t.service).acceptedFiles).toEqual([valid2]);
        expect(connect(t.service).rejectedFiles).toEqual([]);

        t.service.stop();
    });

    it("validates files in setFiles with replacement semantics", () => {
        const onFileAccept = vi.fn();
        const onFileReject = vi.fn();
        const onFileChange = vi.fn();
        const t = createTestMachine(machine, {
            id: "set-files",
            accept: ["image/*"],
            maxFiles: 2,
            minFileSize: 10,
            maxFileSize: 100,
            validate: (file) =>
                file.name.startsWith("blocked") ? ["CUSTOM_BLOCKED"] : null,
            onFileAccept,
            onFileReject,
            onFileChange,
        });

        const initial = makeFile("initial.png", 20, "image/png");
        t.service.send({ type: "FILES.ADD", files: [initial] });
        expect(connect(t.service).acceptedFiles).toEqual([initial]);

        onFileAccept.mockClear();
        onFileReject.mockClear();
        onFileChange.mockClear();

        const ok1 = makeFile("ok1.png", 20, "image/png");
        const ok2 = makeFile("ok2.png", 30, "image/png");
        const extra = makeFile("ok3.png", 40, "image/png");
        const wrongType = makeFile("doc.txt", 20, "text/plain");
        const tooSmall = makeFile("tiny.png", 2, "image/png");
        const tooLarge = makeFile("huge.png", 200, "image/png");
        const customBad = makeFile("blocked.png", 20, "image/png");

        connect(t.service).setFiles([
            ok1,
            wrongType,
            tooSmall,
            tooLarge,
            customBad,
            ok2,
            extra,
        ]);

        const api = connect(t.service);
        expect(api.acceptedFiles).toEqual([ok1, ok2]);
        expect(api.rejectedFiles).toEqual([
            { file: wrongType, errors: ["FILE_INVALID_TYPE"] },
            { file: tooSmall, errors: ["FILE_TOO_SMALL"] },
            { file: tooLarge, errors: ["FILE_TOO_LARGE"] },
            { file: customBad, errors: ["CUSTOM_BLOCKED"] },
            { file: extra, errors: ["TOO_MANY_FILES"] },
        ]);
        expect(onFileAccept).toHaveBeenCalledWith({ files: [ok1, ok2] });
        expect(onFileReject).toHaveBeenCalledWith({ files: api.rejectedFiles });
        expect(onFileChange).toHaveBeenCalledWith({
            acceptedFiles: [ok1, ok2],
            rejectedFiles: api.rejectedFiles,
        });

        t.service.stop();
    });

    it("invokes registered onDispose callback when service stops", () => {
        const onDispose = vi.fn();
        const t = createTestMachine(machine, { id: "dispose" });
        t.service.refs.set("onDispose", onDispose);
        t.service.stop();
        expect(onDispose).toHaveBeenCalledTimes(1);
    });

    it("computes maxFilesReached, remainingFiles, custom itemDeleteTrigger id, and setClipboardFiles", () => {
        const t = createTestMachine(machine, {
            id: "fu-limits",
            maxFiles: 2,
            ids: {
                itemDeleteTrigger: (id) => `del-${id}`,
            },
        });

        expect(connect(t.service).maxFilesReached).toBe(false);
        expect(connect(t.service).remainingFiles).toBe(2);

        const f1 = makeFile("clip1.txt", 12);
        const f2 = makeFile("clip2.txt", 16);

        const emptyDt = { items: [], files: [] } as unknown as DataTransfer;
        expect(connect(t.service).setClipboardFiles(emptyDt)).toBe(false);

        const dt = {
            items: [
                { kind: "string", getAsFile: () => null },
                { kind: "file", getAsFile: () => f1 },
            ],
            files: [],
        } as unknown as DataTransfer;

        expect(connect(t.service).setClipboardFiles(dt)).toBe(true);
        expect(connect(t.service).acceptedFiles).toEqual([f1]);
        expect(connect(t.service).remainingFiles).toBe(1);
        expect(connect(t.service).maxFilesReached).toBe(false);
        expect(connect(t.service).getItemDeleteTriggerId(f1)).toBe(
            `del-${f1.name}-${f1.size}-${f1.lastModified}`,
        );

        t.service.send({ type: "FILES.ADD", files: [f2] });
        expect(connect(t.service).remainingFiles).toBe(0);
        expect(connect(t.service).maxFilesReached).toBe(true);

        t.service.stop();
    });

    it("supports async transformFiles and tracks transforming state", async () => {
        let resolveTransform!: (files: File[]) => void;
        const transformFiles = vi.fn(
            () =>
                new Promise<File[]>((resolve) => {
                    resolveTransform = resolve;
                }),
        );
        const t = createTestMachine(machine, {
            id: "fu-transform",
            maxFiles: 2,
            transformFiles,
        });

        const raw = makeFile("raw.txt", 10);
        const transformed = makeFile("compressed.txt", 5);

        t.service.send({ type: "FILES.ADD", files: [raw] });
        expect(connect(t.service).transforming).toBe(true);
        expect(connect(t.service).acceptedFiles).toEqual([]);

        resolveTransform([transformed]);
        await Promise.resolve();
        await Promise.resolve();

        expect(connect(t.service).transforming).toBe(false);
        expect(connect(t.service).acceptedFiles).toEqual([transformed]);

        t.service.stop();
    });

    it("preserves overlapping additive transformFiles batches and cancels on clear", async () => {
        const resolvers: ((files: File[]) => void)[] = [];
        const transformFiles = vi.fn(
            () =>
                new Promise<File[]>((resolve) => {
                    resolvers.push(resolve);
                }),
        );
        const t = createTestMachine(machine, {
            id: "fu-transform-overlap",
            maxFiles: 3,
            transformFiles,
        });

        const fileA = makeFile("a.txt", 10);
        const fileB = makeFile("b.txt", 20);
        const fileC = makeFile("c.txt", 30);

        t.service.send({ type: "FILES.ADD", files: [fileA] });
        t.service.send({ type: "FILES.ADD", files: [fileB] });
        expect(connect(t.service).transforming).toBe(true);

        // Resolve second batch before first; FIFO chaining preserves [A, B]
        // and keeps transforming true until both settle.
        resolvers[1]!([fileB]);
        await Promise.resolve();
        await Promise.resolve();
        expect(connect(t.service).transforming).toBe(true);

        resolvers[0]!([fileA]);
        await new Promise((r) => setTimeout(r, 0));
        expect(connect(t.service).transforming).toBe(false);
        expect(connect(t.service).acceptedFiles).toEqual([fileA, fileB]);

        // Pending transform is cancelled when clearFiles runs.
        t.service.send({ type: "FILES.ADD", files: [fileC] });
        expect(connect(t.service).transforming).toBe(true);
        connect(t.service).clearFiles();
        expect(connect(t.service).transforming).toBe(false);
        resolvers[2]!([fileC]);
        await new Promise((r) => setTimeout(r, 0));
        expect(connect(t.service).acceptedFiles).toEqual([]);

        t.service.stop();
    });

    it("clears transform tracking on stop/restart so new batches do not wait on discarded work", async () => {
        const resolvers: ((files: File[]) => void)[] = [];
        const transformFiles = vi.fn(
            () =>
                new Promise<File[]>((resolve) => {
                    resolvers.push(resolve);
                }),
        );
        const t = createTestMachine(machine, {
            id: "fu-transform-restart",
            maxFiles: 2,
            transformFiles,
        });

        const fileA = makeFile("a.txt", 10);
        const fileB = makeFile("b.txt", 20);

        t.service.send({ type: "FILES.ADD", files: [fileA] });
        expect(connect(t.service).transforming).toBe(true);

        // Stop and restart while A is still pending.
        t.service.stop();
        expect(connect(t.service).transforming).toBe(false);
        t.service.start();

        t.service.send({ type: "FILES.ADD", files: [fileB] });
        expect(connect(t.service).transforming).toBe(true);

        // B resolves while A is still pending -> B must complete immediately.
        resolvers[1]!([fileB]);
        await new Promise((r) => setTimeout(r, 0));
        expect(connect(t.service).transforming).toBe(false);
        expect(connect(t.service).acceptedFiles).toEqual([fileB]);

        // Late resolution of A is ignored.
        resolvers[0]!([fileA]);
        await new Promise((r) => setTimeout(r, 0));
        expect(connect(t.service).transforming).toBe(false);
        expect(connect(t.service).acceptedFiles).toEqual([fileB]);

        t.service.stop();
    });

    it("keeps later transform batches runnable when onFileAccept throws", async () => {
        const resolvers: ((files: File[]) => void)[] = [];
        const transformFiles = vi.fn(
            () =>
                new Promise<File[]>((resolve) => {
                    resolvers.push(resolve);
                }),
        );
        const unhandled: unknown[] = [];
        const onUnhandled = (reason: unknown) => {
            unhandled.push(reason);
        };
        const proc = (
            globalThis as {
                process?: {
                    on(event: string, cb: (reason: unknown) => void): void;
                    off(event: string, cb: (reason: unknown) => void): void;
                };
            }
        ).process;
        proc?.on("unhandledRejection", onUnhandled);

        let throwOnce = true;
        const t = createTestMachine(machine, {
            id: "fu-transform-throw",
            maxFiles: 3,
            transformFiles,
            onFileAccept() {
                if (throwOnce) {
                    throwOnce = false;
                    throw new Error("boom");
                }
            },
        });

        try {
            const fileA = makeFile("a.txt", 10);
            const fileB = makeFile("b.txt", 20);
            const fileC = makeFile("c.txt", 30);

            t.service.send({ type: "FILES.ADD", files: [fileA] });
            t.service.send({ type: "FILES.ADD", files: [fileB] });

            resolvers[0]!([fileA]);
            resolvers[1]!([fileB]);
            await new Promise((r) => setTimeout(r, 10));

            expect(unhandled).toHaveLength(1);
            expect((unhandled[0] as Error).message).toBe("boom");
            expect(connect(t.service).transforming).toBe(false);
            expect(connect(t.service).acceptedFiles).toEqual([fileA, fileB]);

            t.service.send({ type: "FILES.ADD", files: [fileC] });
            resolvers[2]!([fileC]);
            await new Promise((r) => setTimeout(r, 10));
            expect(connect(t.service).transforming).toBe(false);
            expect(connect(t.service).acceptedFiles).toEqual([
                fileA,
                fileB,
                fileC,
            ]);
        } finally {
            proc?.off("unhandledRejection", onUnhandled);
            t.service.stop();
        }
    });
});
