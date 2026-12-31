import { formatFileSize, normalizeAcceptAttr } from "./file-upload.machine";
import type {
    ClipboardDataTransfer,
    FileUploadApi,
    FileUploadService,
    ItemType,
} from "./file-upload.types";

const fileKey = (file: File): string =>
    `${file.name}-${file.size}-${file.lastModified}`;

export function connect(service: FileUploadService): FileUploadApi {
    const { state, context, prop, send } = service;
    const id = prop("id");
    const ids = prop("ids");
    const maxFiles = prop("maxFiles") ?? 1;
    const acceptedFiles = context.get("acceptedFiles");
    const rejectedFiles = context.get("rejectedFiles");

    return {
        dragging: state.matches("dragging"),
        focused: state.matches("focused"),
        transforming: context.get("transforming"),
        disabled: Boolean(prop("disabled")),
        readOnly: Boolean(prop("readOnly")),
        required: Boolean(prop("required")),
        invalid: Boolean(prop("invalid")),
        maxFiles,
        maxFilesReached: acceptedFiles.length >= maxFiles,
        remainingFiles: Math.max(0, maxFiles - acceptedFiles.length),
        multiple: maxFiles > 1,
        acceptAttr: normalizeAcceptAttr(prop("accept")),
        acceptedFiles,
        rejectedFiles,
        setFiles(files: File[]) {
            send({ type: "FILES.SET", files });
        },
        setClipboardFiles(dt: ClipboardDataTransfer): boolean {
            if (!dt) return false;
            const files: File[] = [];
            if (dt.items && dt.items.length > 0) {
                for (const item of Array.from(dt.items)) {
                    if (item.kind === "file") {
                        const file = item.getAsFile();
                        if (file) files.push(file);
                    }
                }
            } else if (dt.files && dt.files.length > 0) {
                files.push(...Array.from(dt.files));
            }
            if (files.length === 0) return false;
            send({ type: "FILES.ADD", files });
            return true;
        },
        resetFiles(files: File[]) {
            send({ type: "FILES.RESET", files });
        },
        clearFiles() {
            send({ type: "FILES.CLEAR" });
        },
        clearRejectedFiles() {
            send({ type: "REJECTED_FILES.CLEAR" });
        },
        deleteFile(file: File, itemType?: ItemType) {
            send({ type: "FILE.DELETE", file, itemType });
        },
        getFileSize(file: File) {
            return formatFileSize(file.size, prop("locale"));
        },
        dir: prop("dir") ?? "ltr",
        rootId: ids?.root ?? `file-upload:${id}`,
        dropzoneId: ids?.dropzone ?? `file-upload:${id}:dropzone`,
        hiddenInputId: ids?.hiddenInput ?? `file-upload:${id}:input`,
        triggerId: ids?.trigger ?? `file-upload:${id}:trigger`,
        labelId: ids?.label ?? `file-upload:${id}:label`,
        getItemId(file: File) {
            const key = fileKey(file);
            return ids?.item?.(key) ?? `file-upload:${id}:item:${key}`;
        },
        getItemNameId(file: File) {
            const key = fileKey(file);
            return ids?.itemName?.(key) ?? `file-upload:${id}:item-name:${key}`;
        },
        getItemSizeTextId(file: File) {
            const key = fileKey(file);
            return (
                ids?.itemSizeText?.(key) ?? `file-upload:${id}:item-size:${key}`
            );
        },
        getItemPreviewId(file: File) {
            const key = fileKey(file);
            return (
                ids?.itemPreview?.(key) ??
                `file-upload:${id}:item-preview:${key}`
            );
        },
        getItemDeleteTriggerId(file: File) {
            const key = fileKey(file);
            return (
                ids?.itemDeleteTrigger?.(key) ??
                `file-upload:${id}:item-delete:${key}`
            );
        },
    };
}
