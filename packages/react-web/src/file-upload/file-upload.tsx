// The file upload: Root on Zag's file upload machine, a drop zone (its icon, headline and
// supporting text, and the trigger button inside it), the list of files, and the ready-made
// FileUpload over them. A file is a ListItem (its preview, name, size, and a remove IconButton)
// with a LinearProgress under it while the app reports one; a rejected file shows why instead of
// its size. The drop zone is a drop target, not a button: the trigger inside it opens the file
// dialog and is what the keyboard reaches.

import { fileUploadAnatomy } from "@pureform/anatomy";
import type {
    buttonAnatomy,
    iconButtonAnatomy,
    linearProgressAnatomy,
    listItemAnatomy,
} from "@pureform/anatomy";
import {
    FILE_UPLOAD_ROOT_PROPS,
    fileUploadErrorText,
    fileUploadItemTestId,
    fileUploadProgress,
    fileUploadSelection,
    isPresent,
    isPreviewable,
} from "@pureform/binding-core";
import type { FileUploadInstances } from "@pureform/binding-core";
import type { MutableInteractionSource } from "@pureform/binding-core/interaction";
import {
    connectFileUploadWeb,
    overDefaults,
    fileUploadMachineProps,
    fileUploadValueProps,
} from "@pureform/binding-web";
import type {
    FileUploadDomContentProps,
    FileUploadDomRootOwnProps,
    FileUploadDomValueDetails,
    FileUploadWebApi,
} from "@pureform/binding-web";
import { writeInputFiles } from "@pureform/binding-web";
import {
    normalizeReactProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-react-web";
import * as fileUpload from "@pureform/machines/file-upload";
import {
    type ElementType,
    type ReactNode,
    useEffect,
    useId,
    useState,
} from "react";

import { Button } from "../button";
import { useControllable } from "../controllable";
import { renderErrorSupportingText } from "../error-supporting-text";
import { useFieldsetDisabled, useFormReset } from "../form";
import { CloseIcon, FileIcon, UploadIcon } from "../glyphs";
import { IconButton } from "../icon-button";
import { useIcon } from "../icons";
import { useOwnInteractionSource } from "../interaction";
import { LinearProgress } from "../linear-progress";
import { ListItem } from "../list-item";
import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { ComponentScope, InnerPropsOf, SlotKeyedProps } from "../parts";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

function FileUploadUploadIcon(): ReactNode {
    return useIcon("fileUpload", "upload", { fallback: <UploadIcon /> });
}

function FileUploadFileIcon(): ReactNode {
    return useIcon("fileUpload", "file", { fallback: <FileIcon /> });
}

function FileUploadRemoveIcon(): ReactNode {
    return useIcon("fileUpload", "remove", {
        semantic: "close",
        fallback: <CloseIcon />,
    });
}

type Anatomy = typeof fileUploadAnatomy;
type Instances = FileUploadInstances<File>;

/** What Root shares with its parts. */
interface FileUploadContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: FileUploadWebApi;
    readonly source: MutableInteractionSource | undefined;
    readonly props: FileUploadDomRootOwnProps;
}

const context = createPartContext<FileUploadContextValue>("FileUpload");

/** Root's props: the variant and tokens, the machine's props (`value`, `accept`,
 *  `maxFiles`, …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface FileUploadRootProps
    extends
        Omit<PartProps, keyof FileUploadDomRootOwnProps>,
        FileUploadDomRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface FileUploadPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** The icon's props: a part's, and `mirror` to flip a pointing icon under `rtl`. */
export interface FileUploadIconProps extends FileUploadPartProps {
    readonly mirror?: boolean | undefined;
}

/** An item's props: its file, whether it's accepted or rejected (with the reasons), what its
 *  upload has done (`progress`: a number from 0 to 100, `null` for unknown, left out for none),
 *  and the content of its list item. Without children, it renders the file's row. */
export interface FileUploadItemProps extends Omit<
    FileUploadPartProps,
    "children"
> {
    readonly file: File;
    readonly type?: fileUpload.ItemType | undefined;
    readonly errors?: readonly string[] | undefined;
    readonly progress?: number | null | undefined;
    /** The file's icon when it isn't an image. @default a document */
    readonly icon?: ReactNode;
    /** The remove button's icon. @default a cross */
    readonly removeIcon?: ReactNode;
    readonly children?: ReactNode;
    /** The error part's props, while the file is rejected. */
    readonly errorProps?: FileUploadPartProps | undefined;
    /** The list item drawn for the file, keyed by its parts. */
    readonly listItemProps?: InnerPropsOf<typeof listItemAnatomy> | undefined;
    /** The remove button. */
    readonly iconButtonProps?:
        | InnerPropsOf<typeof iconButtonAnatomy>
        | undefined;
    /** The upload's progress bar. */
    readonly linearProgressProps?:
        | InnerPropsOf<typeof linearProgressAnatomy>
        | undefined;
}

/** The file upload's root, a `<div>` around the label, the drop zone and the list, and the hidden
 *  file input. */
function Root(props: FileUploadRootProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const value = useControllable<"value", File[], FileUploadDomValueDetails>(
        "FileUpload",
        "value",
        props,
    );
    const [hidden, setHidden] = useState<HTMLInputElement | null>(null);
    const fieldsetDisabled = useFieldsetDisabled(hidden);
    const source = useOwnInteractionSource(props.interactionSource);
    const service = useFsmMachine(fileUpload.machine, {
        id: props.id ?? id,
        dir,
        ...fileUploadMachineProps(props),
        disabled: props.disabled || fieldsetDisabled || undefined,
        ...fileUploadValueProps(value.machineProps),
    });
    const api = connectFileUploadWeb(service, normalizeReactProps);
    // Keep browser submission in sync with owner-driven changes too, including clearing files.
    // Native uses picked-file records and has no HTML file input to synchronize.
    useEffect(() => {
        if (hidden) writeInputFiles(hidden, api.acceptedFiles);
    }, [hidden, api.acceptedFiles]);
    useFormReset(hidden, {
        // A file input has no default to write: the browser's reset empties it.
        resetsTo: "",
        writeDefault: () => {},
        onBeforeReset: value.beforeReset,
        onReset: () => {
            // Put back the files shown, then report the default; the input follows the files
            // once they change.
            if (hidden) writeInputFiles(hidden, api.acceptedFiles);
            value.reset(() => api.resetFiles(value.defaultValue ?? []));
        },
    });
    const scope = useComponent(fileUploadAnatomy, {
        selection: fileUploadSelection(props),
        testId: props.testId,
        unstyled: props.unstyled,
    });
    const { as, children, ...rest } = omitProps(props, FILE_UPLOAD_ROOT_PROPS);
    return (
        <context.Provider value={{ scope, api, source, props }}>
            {scope.render("root", {
                element: "div",
                as,
                machine: api.getRootProps(),
                props: {
                    ...rest,
                    children: (
                        <>
                            {children}
                            <input
                                {...(api.getHiddenInputProps() as object)}
                                form={props.form}
                                ref={setHidden}
                            />
                        </>
                    ),
                },
            })}
        </context.Provider>
    );
}

/** The label above the drop zone: a `<label>` for the file input, so a press opens the dialog. */
function Label({ unstyled, ...props }: FileUploadPartProps): ReactNode {
    const { scope, api } = context.use("Label");
    return scope.render("label", {
        element: "label",
        machine: api.getLabelProps(),
        unstyled,
        props,
    });
}

/** The drop zone: files dropped on it are accepted or rejected. It holds the icon, the headline,
 *  the supporting text and the trigger. */
function Dropzone({ unstyled, ...props }: FileUploadPartProps): ReactNode {
    const { scope, api } = context.use("Dropzone");
    return scope.render("dropzone", {
        element: "div",
        // The trigger inside opens the dialog; the zone itself only takes drops.
        machine: api.getDropzoneProps({ disableClick: true }),
        states: { dragged: api.dragging },
        unstyled,
        props,
    });
}

/** The drop zone's icon. */
function Icon({ unstyled, mirror, ...props }: FileUploadIconProps): ReactNode {
    const { scope } = context.use("Icon");
    return scope.render("icon", {
        element: "span",
        machine: { "aria-hidden": "true" },
        states: { mirrored: mirror },
        unstyled,
        props,
    });
}

/** The drop zone's headline. */
function Headline({ unstyled, ...props }: FileUploadPartProps): ReactNode {
    const { scope } = context.use("Headline");
    return scope.render("headline", { element: "span", unstyled, props });
}

/** The drop zone's supporting text: the accepted types and limits. While Root has an `error`, it
 *  shows the error instead. */
function SupportingText(props: FileUploadPartProps): ReactNode {
    const { scope, props: root } = context.use("SupportingText");
    return renderErrorSupportingText(scope, root.error, props);
}

/** The trigger: a Button that opens the file dialog. Its props are the Button's. */
function Trigger(
    props: Omit<React.ComponentProps<typeof Button>, "onClick">,
): ReactNode {
    const { api } = context.use("Trigger");
    return <Button {...(api.getTriggerProps() as object)} {...props} />;
}

/** The list of files. */
function ItemGroup({ unstyled, ...props }: FileUploadPartProps): ReactNode {
    const { scope, api } = context.use("ItemGroup");
    return scope.render("itemGroup", {
        element: "ul",
        machine: api.getItemGroupProps(),
        unstyled,
        props,
    });
}

/** A rejected file's reason, as the drop zone's error color draws it. */
function ErrorText({ unstyled, ...props }: FileUploadPartProps): ReactNode {
    const { scope } = context.use("Error");
    return scope.render("error", { element: "span", unstyled, props });
}

// An image file's preview, once its object URL is made; revoked when it goes.
function Preview({
    file,
    type,
}: {
    readonly file: File;
    readonly type: fileUpload.ItemType;
}): ReactNode {
    const { api } = context.use("Item");
    const [url, setUrl] = useState<string | undefined>(undefined);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- one object URL per file; the api is new each render
    useEffect(() => api.createFileUrl(file, setUrl), [file]);
    return url === undefined ? null : (
        // oxlint-disable-next-line jsx-a11y/alt-text -- Zag's preview image props carry `alt` ("preview of <name>")
        <img
            {...(api.getItemPreviewImageProps({ file, type, url }) as object)}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
    );
}

/** A file's row, an `<li>`: a list item with the file's preview, name and size (or the reasons
 *  it was rejected) and a remove button, and a progress bar under it while its `progress` is
 *  given. */
function Item({
    unstyled,
    file,
    type = "accepted",
    errors,
    progress,
    icon,
    removeIcon,
    children,
    errorProps,
    listItemProps,
    iconButtonProps,
    linearProgressProps,
    ...props
}: FileUploadItemProps): ReactNode {
    const { scope, api, props: root } = context.use("Item");
    const item = { file, type };
    const rejected = type === "rejected";
    const image = !rejected && isPreviewable(file);
    const upload = fileUploadProgress(
        progress === undefined ? undefined : () => progress,
        file,
    );
    return scope.render("item", {
        element: "li",
        machine: api.getItemProps(item),
        unstyled,
        props: {
            ...props,
            children: children ?? (
                <>
                    <ListItem
                        {...overDefaults(
                            {
                                testId: fileUploadItemTestId(root.testId),
                                slotProps: {
                                    headline: api.getItemNameProps(item),
                                    supportingText:
                                        api.getItemSizeTextProps(item),
                                } as object,
                            },
                            listItemProps ?? {},
                        )}
                        leadingType={image ? "thumbnail" : "icon"}
                        leading={
                            image ? (
                                <Preview file={file} type={type} />
                            ) : (
                                (icon ?? <FileUploadFileIcon />)
                            )
                        }
                        headline={file.name}
                        supportingText={
                            rejected ? (
                                <ErrorText {...errorProps}>
                                    {fileUploadErrorText(
                                        errors ?? [],
                                        file,
                                        root.errorMessage,
                                    )}
                                </ErrorText>
                            ) : (
                                api.getFileSize(file)
                            )
                        }
                        trailingControl
                        trailing={
                            <IconButton
                                {...iconButtonProps}
                                {...(api.getItemDeleteTriggerProps(
                                    item,
                                ) as object)}
                                aria-label={
                                    root.removeLabel?.(file) ??
                                    `Remove ${file.name}`
                                }
                                icon={removeIcon ?? <FileUploadRemoveIcon />}
                            />
                        }
                    />
                    {upload.shown ? (
                        <LinearProgress
                            {...linearProgressProps}
                            value={upload.value}
                            aria-label={`Uploading ${file.name}`}
                        />
                    ) : null}
                </>
            ),
        },
    });
}

/** The ready-made file upload's props: Root's, with `className`, `style`, and `slotProps` keyed
 *  by part (a file's `item` and `error` also by file, `FileUploadItemInstance`), and the
 *  content. */
export interface FileUploadProps
    extends
        Omit<FileUploadRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy, never, Instances>,
        FileUploadDomContentProps<ReactNode> {
    /** The trigger, drawn as a button. */
    readonly buttonProps?: InnerPropsOf<typeof buttonAnatomy> | undefined;
    /** Every file's list item, keyed by its parts. */
    readonly listItemProps?: FileUploadItemProps["listItemProps"];
    /** Every file's remove button. */
    readonly iconButtonProps?: FileUploadItemProps["iconButtonProps"];
    /** Every upload's progress bar. */
    readonly linearProgressProps?: FileUploadItemProps["linearProgressProps"];
}

// Inside Root, so it can read the files and whether an error shows.
function ReadyMadeContent({
    own,
}: {
    readonly own: FileUploadProps;
}): ReactNode {
    const { api, props } = context.use("Root");
    const slot = useSlotProps<Anatomy, never, Instances>(own);
    const eachItem = slot.each("item");
    const eachError = slot.each("error");
    const accepted = api.acceptedFiles.length;
    const supporting =
        isPresent(own.supportingText) || props.error !== undefined;
    return (
        <>
            {isPresent(own.label) ? (
                <Label {...slot("label")}>{own.label}</Label>
            ) : null}
            <Dropzone {...slot("dropzone")}>
                <Icon {...slot("icon")}>
                    {own.icon ?? <FileUploadUploadIcon />}
                </Icon>
                <Headline {...slot("headline")}>
                    {own.headline ?? "Drop files here"}
                </Headline>
                {supporting ? (
                    <SupportingText {...slot("supportingText")}>
                        {own.supportingText}
                    </SupportingText>
                ) : null}
                {own.trigger === null ? null : (
                    <Trigger
                        {...own.buttonProps}
                        variant="outlined"
                        label={own.trigger ?? "Choose files"}
                    />
                )}
            </Dropzone>
            {api.acceptedFiles.length + api.rejectedFiles.length > 0 ? (
                <ItemGroup {...slot("itemGroup")}>
                    {api.acceptedFiles.map((file, index) => (
                        <Item
                            key={`${index}-${file.name}-${file.size}`}
                            file={file}
                            progress={props.progress?.(file)}
                            icon={own.fileIcon?.(file)}
                            removeIcon={own.removeIcon}
                            listItemProps={own.listItemProps}
                            iconButtonProps={own.iconButtonProps}
                            linearProgressProps={own.linearProgressProps}
                            {...slot(
                                "item",
                                eachItem
                                    ? { index, item: file, type: "accepted" }
                                    : undefined,
                            )}
                        />
                    ))}
                    {api.rejectedFiles.map(({ file, errors }, index) => {
                        const row =
                            eachItem || eachError
                                ? {
                                      index: accepted + index,
                                      item: file,
                                      type: "rejected" as const,
                                  }
                                : undefined;
                        return (
                            <Item
                                key={`rejected-${index}-${file.name}-${file.size}`}
                                file={file}
                                type="rejected"
                                errors={errors}
                                icon={own.fileIcon?.(file)}
                                removeIcon={own.removeIcon}
                                errorProps={slot("error", row)}
                                listItemProps={own.listItemProps}
                                iconButtonProps={own.iconButtonProps}
                                linearProgressProps={own.linearProgressProps}
                                {...slot("item", row)}
                            />
                        );
                    })}
                </ItemGroup>
            ) : null}
        </>
    );
}

/** The ready-made file upload: the label, the drop zone with its icon, headline, supporting text
 *  and trigger, and the list of files. */
function ReadyMade(props: FileUploadProps): ReactNode {
    const slot = useSlotProps<Anatomy, never, Instances>(props);
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        label: _label,
        icon: _icon,
        headline: _headline,
        supportingText: _supportingText,
        trigger: _trigger,
        fileIcon: _fileIcon,
        removeIcon: _removeIcon,
        buttonProps: _buttonProps,
        listItemProps: _listItemProps,
        iconButtonProps: _iconButtonProps,
        linearProgressProps: _linearProgressProps,
        ...rootProps
    } = props;
    return (
        <Root {...rootProps} {...(slot("root") as object)}>
            <ReadyMadeContent own={props} />
        </Root>
    );
}

/** Pureform's file upload. Use it ready-made, `<FileUpload label="Attachments" accept="image/*"
 *  maxFiles={3} />`, or compose its parts under `FileUpload.Root`: `Label`, a `Dropzone` holding
 *  `Icon`, `Headline`, `SupportingText` and the `Trigger`, and an `ItemGroup` of `Item`s. */
export const FileUpload = Object.assign(ReadyMade, {
    Root,
    Label,
    Dropzone,
    Icon,
    Headline,
    SupportingText,
    Trigger,
    ItemGroup,
    Item,
    Error: ErrorText,
});
