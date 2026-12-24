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
});
