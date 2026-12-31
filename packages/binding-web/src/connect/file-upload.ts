import { MachineStatus } from "@pureform/fsm-core";
import * as fileUpload from "@pureform/machines/file-upload";

import type { WebNormalizeProps } from "./button";

const dataAttr = (condition: boolean | undefined): "" | undefined =>
    condition ? "" : undefined;

const ariaAttr = (condition: boolean | undefined): "true" | undefined =>
    condition ? "true" : undefined;

export interface FileUploadWebApi extends fileUpload.Api {
    readonly openFilePicker: () => void;
    readonly createFileUrl: (
        file: File,
        cb: (url: string) => void,
    ) => () => void;
    readonly getRootProps: () => Record<string, unknown>;
    readonly getLabelProps: () => Record<string, unknown>;
    readonly getDropzoneProps: (
        props?: fileUpload.DropzoneProps,
    ) => Record<string, unknown>;
    readonly getTriggerProps: () => Record<string, unknown>;
    readonly getHiddenInputProps: () => Record<string, unknown>;
    readonly getItemGroupProps: (
        props?: fileUpload.ItemGroupProps,
    ) => Record<string, unknown>;
    readonly getItemProps: (
        props: fileUpload.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemNameProps: (
        props: fileUpload.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemSizeTextProps: (
        props: fileUpload.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemPreviewProps: (
        props: fileUpload.ItemProps,
    ) => Record<string, unknown>;
    readonly getItemPreviewImageProps: (
        props: fileUpload.ItemPreviewImageProps,
    ) => Record<string, unknown>;
    readonly getItemDeleteTriggerProps: (
        props: fileUpload.ItemProps,
    ) => Record<string, unknown>;
    readonly getClearTriggerProps: () => Record<string, unknown>;
}

interface FileUploadDomController {
    service: fileUpload.Service;
    inputEl: HTMLInputElement | null;
    doc: Document | null;
    cleanupDocumentDrop: (() => void) | null;
    readonly setInputEl: (el: HTMLElement | null) => void;
    readonly syncDocumentDrop: () => void;
}

const controllers = new WeakMap<object, FileUploadDomController>();

function getController(service: fileUpload.Service): FileUploadDomController {
    const key = service.refs as object;
    let ctrl = controllers.get(key);
    if (ctrl) {
        ctrl.service = service;
        return ctrl;
    }

    const cleanupDocumentDrop = () => {
        ctrl!.cleanupDocumentDrop?.();
        ctrl!.cleanupDocumentDrop = null;
        ctrl!.doc = null;
    };

    const syncDocumentDrop = () => {
        const shouldPrevent =
            ctrl!.service.getStatus() === MachineStatus.Started &&
            ctrl!.service.prop("preventDocumentDrop") !== false;
        const targetDoc =
            ctrl!.inputEl?.ownerDocument ??
            (typeof document !== "undefined" ? document : null);

        if (!shouldPrevent || !targetDoc) {
            cleanupDocumentDrop();
            return;
        }

        if (ctrl!.cleanupDocumentDrop && ctrl!.doc === targetDoc) {
            return;
        }

        cleanupDocumentDrop();

        const onDragOver = (event: DragEvent) => {
            event.preventDefault();
        };
        const onDrop = (event: DragEvent) => {
            event.preventDefault();
        };

        targetDoc.addEventListener("dragover", onDragOver);
        targetDoc.addEventListener("drop", onDrop);
        ctrl!.doc = targetDoc;
        ctrl!.cleanupDocumentDrop = () => {
            targetDoc.removeEventListener("dragover", onDragOver);
            targetDoc.removeEventListener("drop", onDrop);
        };
    };

    const dispose = () => {
        cleanupDocumentDrop();
        ctrl!.inputEl = null;
    };

    ctrl = {
        service,
        inputEl: null,
        doc: null,
        cleanupDocumentDrop: null,
        setInputEl(el) {
            const nextEl = el as HTMLInputElement | null;
            if (ctrl!.inputEl === nextEl) return;
            const wasMounted = ctrl!.inputEl !== null;
            ctrl!.inputEl = nextEl;
            if (!nextEl && wasMounted) {
                cleanupDocumentDrop();
            } else if (nextEl) {
                syncDocumentDrop();
            }
        },
        syncDocumentDrop,
    };

    service.refs.set("onDispose", dispose);
    controllers.set(key, ctrl);
    return ctrl;
}

export function connectFileUploadWeb(
    service: fileUpload.Service,
    normalize: WebNormalizeProps,
): FileUploadWebApi {
    const api = fileUpload.connect(service);
    const ctrl = getController(service);
    ctrl.syncDocumentDrop();
    const translations = service.prop("translations");
    const interactive = !api.disabled && !api.readOnly;

    const openFilePicker = () => {
        if (!interactive) return;
        const input =
            ctrl.inputEl ??
            (typeof document !== "undefined"
                ? (document.getElementById(
                      api.hiddenInputId,
                  ) as HTMLInputElement | null)
                : null);
        input?.click();
    };

    return {
        ...api,
        openFilePicker,
        createFileUrl(file: File, cb: (url: string) => void) {
            const url = URL.createObjectURL(file);
            cb(url);
            return () => {
                URL.revokeObjectURL(url);
            };
        },
        getRootProps() {
            return normalize({
                id: api.rootId,
                dir: api.dir,
                "data-scope": "file-upload",
                "data-part": "root",
                "data-disabled": dataAttr(api.disabled),
                "data-dragging": dataAttr(api.dragging),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
            });
        },
        getLabelProps() {
            return normalize({
                id: api.labelId,
                htmlFor: api.hiddenInputId,
                "data-scope": "file-upload",
                "data-part": "label",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                "data-required": dataAttr(api.required),
            });
        },
        getDropzoneProps(props: fileUpload.DropzoneProps = {}) {
            return normalize({
                id: api.dropzoneId,
                role: props.disableClick ? undefined : "button",
                tabIndex: api.disabled || props.disableClick ? undefined : 0,
                "aria-label": translations?.dropzone ?? "dropzone",
                "aria-disabled": ariaAttr(api.disabled),
                "aria-invalid": ariaAttr(api.invalid),
                "data-scope": "file-upload",
                "data-part": "dropzone",
                "data-disabled": dataAttr(api.disabled),
                "data-dragging": dataAttr(api.dragging),
                "data-invalid": dataAttr(api.invalid),
                "data-readonly": dataAttr(api.readOnly),
                onClick(event: MouseEvent) {
                    if (props.disableClick || !interactive) return;
                    if (event.defaultPrevented) return;
                    openFilePicker();
                },
                onKeyDown(event: KeyboardEvent) {
                    if (props.disableClick || !interactive) return;
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openFilePicker();
                    }
                },
                onFocus() {
                    service.send({ type: "DROPZONE.FOCUS" });
                },
                onBlur() {
                    service.send({ type: "DROPZONE.BLUR" });
                },
                onDragOver(event: DragEvent) {
                    if (!interactive || service.prop("allowDrop") === false) {
                        return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    if (event.dataTransfer) {
                        event.dataTransfer.dropEffect = "copy";
                    }
                    service.send({ type: "DROPZONE.DRAG_OVER" });
                },
                onDragLeave(event: DragEvent) {
                    if (service.prop("allowDrop") === false) return;
                    const currentTarget =
                        event.currentTarget as HTMLElement | null;
                    const related = event.relatedTarget as Node | null;
                    if (
                        currentTarget &&
                        related &&
                        currentTarget.contains(related)
                    ) {
                        return;
                    }
                    service.send({ type: "DROPZONE.DRAG_LEAVE" });
                },
                onDrop(event: DragEvent) {
                    if (!interactive || service.prop("allowDrop") === false) {
                        return;
                    }
                    event.preventDefault();
                    event.stopPropagation();
                    const files = Array.from(event.dataTransfer?.files ?? []);
                    service.send({ type: "DROPZONE.DROP", files });
                },
            });
        },
        getTriggerProps() {
            return normalize({
                id: api.triggerId,
                type: "button",
                disabled: api.disabled,
                "data-scope": "file-upload",
                "data-part": "trigger",
                "data-disabled": dataAttr(api.disabled),
                "data-invalid": dataAttr(api.invalid),
                onClick() {
                    openFilePicker();
                },
            });
        },
        getHiddenInputProps() {
            const directory = service.prop("directory");
            return normalize({
                id: api.hiddenInputId,
                type: "file",
                tabIndex: -1,
                name: service.prop("name"),
                accept: api.acceptAttr,
                multiple: api.multiple,
                disabled: api.disabled || api.readOnly,
                required: api.required,
                capture: service.prop("capture"),
                webkitdirectory: directory ? "" : undefined,
                style: {
                    position: "absolute",
                    width: "1px",
                    height: "1px",
                    padding: 0,
                    margin: "-1px",
                    overflow: "hidden",
                    clip: "rect(0, 0, 0, 0)",
                    whiteSpace: "nowrap",
                    border: 0,
                },
                "data-scope": "file-upload",
                "data-part": "hidden-input",
                ref: ctrl.setInputEl,
                onChange(event: Event) {
                    const input = event.currentTarget as HTMLInputElement;
                    const files = Array.from(input.files ?? []);
                    if (files.length === 0) return;
                    service.send({ type: "FILES.ADD", files });
                },
            });
        },
        getItemGroupProps(props: fileUpload.ItemGroupProps = {}) {
            return normalize({
                "data-scope": "file-upload",
                "data-part": "item-group",
                "data-type": props.type ?? "accepted",
                "data-disabled": dataAttr(api.disabled),
            });
        },
        getItemProps(props: fileUpload.ItemProps) {
            return normalize({
                id: api.getItemId(props.file),
                "data-scope": "file-upload",
                "data-part": "item",
                "data-type": props.type ?? "accepted",
                "data-disabled": dataAttr(api.disabled),
            });
        },
        getItemNameProps(props: fileUpload.ItemProps) {
            return normalize({
                id: api.getItemNameId(props.file),
                "data-scope": "file-upload",
                "data-part": "item-name",
                "data-type": props.type ?? "accepted",
                "data-disabled": dataAttr(api.disabled),
            });
        },
        getItemSizeTextProps(props: fileUpload.ItemProps) {
            return normalize({
                id: api.getItemSizeTextId(props.file),
                "data-scope": "file-upload",
                "data-part": "item-size-text",
                "data-type": props.type ?? "accepted",
                "data-disabled": dataAttr(api.disabled),
            });
        },
        getItemPreviewProps(props: fileUpload.ItemProps) {
            return normalize({
                id: api.getItemPreviewId(props.file),
                "data-scope": "file-upload",
                "data-part": "item-preview",
                "data-type": props.type ?? "accepted",
                "data-disabled": dataAttr(api.disabled),
            });
        },
        getItemPreviewImageProps(props: fileUpload.ItemPreviewImageProps) {
            return normalize({
                src: props.url,
                alt:
                    translations?.itemPreview?.(props.file) ??
                    `preview of ${props.file.name}`,
                "data-scope": "file-upload",
                "data-part": "item-preview-image",
                "data-type": props.type ?? "accepted",
                "data-disabled": dataAttr(api.disabled),
                onLoad() {
                    URL.revokeObjectURL(props.url);
                },
            });
        },
        getItemDeleteTriggerProps(props: fileUpload.ItemProps) {
            const itemType = props.type ?? "accepted";
            return normalize({
                id: api.getItemDeleteTriggerId(props.file),
                type: "button",
                disabled: api.disabled,
                "aria-label":
                    translations?.deleteFile?.(props.file) ??
                    `delete file ${props.file.name}`,
                "data-scope": "file-upload",
                "data-part": "item-delete-trigger",
                "data-type": itemType,
                "data-disabled": dataAttr(api.disabled),
                onClick() {
                    if (!interactive) return;
                    api.deleteFile(props.file, itemType);
                },
            });
        },
        getClearTriggerProps() {
            return normalize({
                type: "button",
                disabled: api.disabled,
                hidden: api.acceptedFiles.length === 0,
                "data-scope": "file-upload",
                "data-part": "clear-trigger",
                "data-disabled": dataAttr(api.disabled),
                onClick() {
                    if (!interactive) return;
                    api.clearFiles();
                },
            });
        },
    };
}
