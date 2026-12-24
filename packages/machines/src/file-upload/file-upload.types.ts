import type { Machine, MachineSchema, Service } from "@pureform/fsm-core";

export type FileError =
    | "TOO_MANY_FILES"
    | "FILE_INVALID_TYPE"
    | "FILE_TOO_LARGE"
    | "FILE_TOO_SMALL"
    | "FILE_INVALID"
    | "FILE_EXISTS"
    | (string & {});

export type FileRejection = {
    readonly file: File;
    readonly errors: FileError[];
};

export type ItemType = "accepted" | "rejected";

export type ItemProps = {
    readonly file: File;
    readonly type?: ItemType | undefined;
};

export type ItemPreviewImageProps = {
    readonly file: File;
    readonly type?: ItemType | undefined;
    readonly url: string;
};

export type DropzoneProps = {
    readonly disableClick?: boolean | undefined;
};

export type FileAccept =
    | string
    | readonly string[]
    | Record<string, readonly string[]>;

export type FileChangeDetails = {
    readonly acceptedFiles: File[];
    readonly rejectedFiles: FileRejection[];
};

export type FileAcceptDetails = {
    readonly files: File[];
};

export type FileRejectDetails = {
    readonly files: FileRejection[];
};

export type FileValidateDetails = {
    readonly acceptedFiles: File[];
    readonly rejectedFiles: FileRejection[];
};

export type FileUploadTranslations = {
    readonly dropzone?: string | undefined;
    readonly itemPreview?: ((file: File) => string) | undefined;
    readonly deleteFile?: ((file: File) => string) | undefined;
};

export type ElementIds = {
    readonly root?: string | undefined;
    readonly dropzone?: string | undefined;
    readonly hiddenInput?: string | undefined;
    readonly trigger?: string | undefined;
    readonly label?: string | undefined;
    readonly item?: ((id: string) => string) | undefined;
    readonly itemName?: ((id: string) => string) | undefined;
    readonly itemSizeText?: ((id: string) => string) | undefined;
    readonly itemPreview?: ((id: string) => string) | undefined;
};

export type FileUploadProps = {
    readonly id: string;
    readonly dir?: "ltr" | "rtl" | undefined;
    readonly ids?: ElementIds | undefined;
    readonly locale?: string | undefined;
    readonly name?: string | undefined;
    readonly accept?: FileAccept | undefined;
    readonly disabled?: boolean | undefined;
    readonly readOnly?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly invalid?: boolean | undefined;
    readonly allowDrop?: boolean | undefined;
    readonly maxFiles?: number | undefined;
    readonly maxFileSize?: number | undefined;
    readonly minFileSize?: number | undefined;
    readonly directory?: boolean | undefined;
    readonly capture?: "user" | "environment" | undefined;
    readonly preventDocumentDrop?: boolean | undefined;
    readonly acceptedFiles?: File[] | undefined;
    readonly defaultAcceptedFiles?: File[] | undefined;
    readonly validate?:
        | ((file: File, details: FileValidateDetails) => FileError[] | null)
        | undefined;
    readonly translations?: FileUploadTranslations | undefined;
    readonly onFileChange?: ((details: FileChangeDetails) => void) | undefined;
    readonly onFileAccept?: ((details: FileAcceptDetails) => void) | undefined;
    readonly onFileReject?: ((details: FileRejectDetails) => void) | undefined;
};

export type FileUploadContext = {
    acceptedFiles: File[];
    rejectedFiles: FileRejection[];
};

export type FileUploadRefs = {
    initialFiles: File[];
    onDispose: (() => void) | null;
};

export type FileUploadState = "idle" | "focused" | "dragging";

export type FileUploadEvent =
    | { type: "FILES.SET"; files: File[] }
    | { type: "FILES.RESET"; files: File[] }
    | { type: "FILES.ADD"; files: File[] }
    | { type: "FILES.CLEAR" }
    | { type: "REJECTED_FILES.CLEAR" }
    | { type: "FILE.DELETE"; file: File; itemType?: ItemType | undefined }
    | { type: "DROPZONE.FOCUS" }
    | { type: "DROPZONE.BLUR" }
    | { type: "DROPZONE.DRAG_OVER" }
    | { type: "DROPZONE.DRAG_LEAVE" }
    | { type: "DROPZONE.DROP"; files: File[] };

export interface FileUploadSchema extends MachineSchema {
    state: FileUploadState;
    props: FileUploadProps;
    context: FileUploadContext;
    refs: FileUploadRefs;
    event: FileUploadEvent;
    action: string;
    guard: string;
    effect: string;
}

export type FileUploadMachine = Machine<FileUploadSchema>;
export type FileUploadService = Service<FileUploadSchema>;

export interface FileUploadApi {
    readonly dragging: boolean;
    readonly focused: boolean;
    readonly disabled: boolean;
    readonly readOnly: boolean;
    readonly required: boolean;
    readonly invalid: boolean;
    readonly maxFiles: number;
    readonly multiple: boolean;
    readonly acceptAttr: string | undefined;
    readonly acceptedFiles: File[];
    readonly rejectedFiles: FileRejection[];
    readonly setFiles: (files: File[]) => void;
    readonly resetFiles: (files: File[]) => void;
    readonly clearFiles: () => void;
    readonly clearRejectedFiles: () => void;
    readonly deleteFile: (file: File, type?: ItemType) => void;
    readonly getFileSize: (file: File) => string;
    readonly dir: "ltr" | "rtl";
    readonly rootId: string;
    readonly dropzoneId: string;
    readonly hiddenInputId: string;
    readonly triggerId: string;
    readonly labelId: string;
    readonly getItemId: (file: File) => string;
    readonly getItemNameId: (file: File) => string;
    readonly getItemSizeTextId: (file: File) => string;
    readonly getItemPreviewId: (file: File) => string;
}
