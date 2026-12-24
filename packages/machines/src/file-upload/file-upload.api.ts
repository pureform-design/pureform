import { formatFileSize, normalizeAcceptAttr } from "./file-upload.machine";
import type {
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

    return {
        dragging: state.matches("dragging"),
        focused: state.matches("focused"),
        disabled: Boolean(prop("disabled")),
        readOnly: Boolean(prop("readOnly")),
        required: Boolean(prop("required")),
        invalid: Boolean(prop("invalid")),
        maxFiles,
        multiple: maxFiles > 1,
        acceptAttr: normalizeAcceptAttr(prop("accept")),
        acceptedFiles: context.get("acceptedFiles"),
        rejectedFiles: context.get("rejectedFiles"),
        setFiles(files: File[]) {
            send({ type: "FILES.SET", files });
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
    };
}
