// The tags input: Root on Zag's tags input machine, the text field's parts as the preset draws
// them (a container holding the optional icons, a chip per value, the input and the floating
// label, then the supporting text), the input chip's parts, and the ready-made TagsInput over
// them. Enter (or the delimiter) adds the typed text as a chip; Backspace highlights the last chip
// and then removes it, and each chip's remove button removes it.

import { inputChipAnatomy, tagsInputAnatomy } from "@pureform/anatomy";
import {
    hasVisiblePlaceholder,
    inputChipSelection,
    isPresent,
    TAGS_INPUT_CONTENT_PROPS,
    TAGS_INPUT_ROOT_PROPS,
    tagsInputChipTestId,
    tagsInputFilled,
    tagsInputSelection,
} from "@pureform/binding-core";
import type {
    InteractionSourceProps,
    TagsInputContentProps,
    TagsInputRootOwnProps,
} from "@pureform/binding-core";
import {
    connectTagsInputWeb,
    tagsInputMachineProps,
} from "@pureform/binding-web";
import type { TagsInputWebApi } from "@pureform/binding-web";
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import * as tagsInput from "@pureform/machines/tags-input";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createSignal,
    createUniqueId,
    For,
    merge,
    omit,
    onSettled,
    Show,
    untrack,
} from "solid-js";

import { useControllable } from "../controllable";
import { renderErrorSupportingText } from "../error-supporting-text";
import { useFieldsetDisabled, useFormReset } from "../form";
import { CloseIcon } from "../glyphs";
import { useIcon } from "../icons";
import {
    itemInteractionSources,
    type ItemInteractionSources,
    useMachineButton,
} from "../interaction";
import { createPartContext } from "../part-context";
import {
    createIconSlot,
    createSlotProps,
    Present,
    useComponent,
} from "../parts";
import type {
    ComponentScope,
    IconSlot,
    InnerPropsOf,
    SlotKeyedProps,
} from "../parts";
import { combinePartProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

function TagsInputRemoveIcon(): JSX.Element {
    const icon = useIcon("tagsInput", "remove", {
        semantic: "close",
        fallback: () => <CloseIcon />,
    });
    return <>{icon()}</>;
}

type Anatomy = typeof tagsInputAnatomy;
type ChipAnatomy = typeof inputChipAnatomy;

/** What Root shares with its parts. */
interface TagsInputContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly chips: ComponentScope<ChipAnatomy>;
    readonly api: Accessor<TagsInputWebApi>;
    readonly sources: ItemInteractionSources;
    readonly error: Accessor<string | undefined>;
    /** The machine's input value as it is now, not as the last render saw it. */
    readonly inputValue: () => string;
    readonly rootPlaceholderFilled: Accessor<boolean>;
    readonly placeholderFilled: Accessor<boolean>;
    readonly setPlaceholderFilled: (filled: boolean) => void;
}

const context = createPartContext<TagsInputContextValue>("TagsInput");

/** What a chip shares with its parts. */
interface ChipContextValue {
    readonly item: Accessor<tagsInput.ChipProps>;
}

const chipContext = createPartContext<ChipContextValue>("TagsInput.Chip");

/** Root's props: the variants and tokens (the chips' variants in `chip`, the rest of their
 *  customization in `chipProps`), the machine's props (`value`,
 *  `max`, `delimiter`, …), `testId` and `unstyled` for every part, `as`, and the element's own
 *  props. */
export interface TagsInputRootProps
    extends
        Omit<PartProps, keyof TagsInputRootOwnProps>,
        TagsInputRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
    /** Every chip's `class`, `style`, `slotProps`, `unstyled`, `testId` and `tokens`, keyed by
     *  the input chip's parts. `testId` replaces the prefix the chips take from Root's. */
    readonly chipProps?: InnerPropsOf<typeof inputChipAnatomy> | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface TagsInputPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** An icon part's props: a part's, and `mirror` to flip it under `rtl`. */
export interface TagsInputIconProps extends TagsInputPartProps {
    readonly mirror?: boolean | undefined;
}

/** A chip's props: its value and place among the values, and the source its interactions are
 *  emitted to. */
export interface TagsInputChipProps
    extends TagsInputPartProps, InteractionSourceProps {
    readonly value: string;
    readonly index: number;
    readonly disabled?: boolean | undefined;
}

/** The field's root, a `<div>` around the container, the supporting text, and the hidden input
 *  the values submit with. */
function Root(props: TagsInputRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const value = useControllable<"value", string[]>(
        "TagsInput",
        "value",
        props,
    );
    const [hidden, setHidden] = createSignal<HTMLInputElement | undefined>(
        undefined,
        { ownedWrite: true },
    );
    const fieldsetDisabled = useFieldsetDisabled(hidden);
    const sources = itemInteractionSources();
    const service = useFsmMachine(
        tagsInput.machine,
        () =>
            ({
                id: props.id ?? id,
                dir: dir(),
                ...sources.machineProps,
                ...tagsInputMachineProps(props),
                disabled: props.disabled || fieldsetDisabled() || undefined,
                ...value.machineProps(),
            }) as tagsInput.TagsInputProps,
    );
    const api = createMemo(() =>
        connectTagsInputWeb(service, normalizeSolidProps, sources.machineProps),
    );
    useFormReset(hidden, {
        resetsTo: () => (value.resetsTo() ?? []).join(", "),
        onBeforeReset: value.beforeReset,
        onReset: () => {
            value.reset(() => {
                service.send({
                    type: "VALUE.SET",
                    value: value.defaultValue ?? [],
                });
                service.send({ type: "INPUT.SET", value: "" });
                service.send({ type: "INPUT.ESCAPE" });
            });
        },
    });
    const scope = useComponent(tagsInputAnatomy, {
        selection: () => tagsInputSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const chips = useComponent(inputChipAnatomy, {
        selection: () => ({
            ...inputChipSelection(props.chip),
            tokens: props.chipProps?.tokens,
        }),
        testId: () =>
            props.chipProps?.testId ?? tagsInputChipTestId(props.testId),
        unstyled: () => props.chipProps?.unstyled,
        indication: () => props.indication,
    });
    const merged = merge(
        omit(props, "as", "chipProps", ...TAGS_INPUT_ROOT_PROPS),
        {
            get children() {
                return (
                    <>
                        {props.children}
                        {/* Its value follows the tags: Zag's sets it once. */}
                        <input
                            {...api().getHiddenInputProps()}
                            ref={setHidden}
                            value={api().valueAsString}
                        />
                    </>
                );
            },
        },
    );
    const [placeholderFilled, setPlaceholderFilled] = createSignal(false);
    return (
        <context.Provider
            value={{
                scope,
                chips,
                api,
                sources,
                error: () => props.error,
                inputValue: () =>
                    untrack(() => service.context.get("inputValue")),
                rootPlaceholderFilled: () =>
                    hasVisiblePlaceholder(props.placeholder),
                placeholderFilled,
                setPlaceholderFilled,
            }}
        >
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                machine: () => api().getRootProps(),
                props: merged,
            })}
        </context.Provider>
    );
}

/** The filled or outlined box holding the icons, the chips, the input, and the label. It counts
 *  as filled while it holds a chip, so the label floats. */
function Container(props: TagsInputPartProps): JSX.Element {
    const { scope, api, rootPlaceholderFilled, placeholderFilled } =
        context.use("Container");
    const rest = omit(props, "unstyled");
    return scope.render("container", {
        element: "div",
        machine: () => api().getContainerProps(),
        states: () => ({
            filled:
                tagsInputFilled(api().count, api().inputValue) ||
                rootPlaceholderFilled() ||
                placeholderFilled(),
        }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The native input the values are typed into. The label names it. */
function Input(props: TagsInputPartProps): JSX.Element {
    const { scope, api, inputValue, setPlaceholderFilled } =
        context.use("Input");
    createEffect(
        () =>
            hasVisiblePlaceholder(
                (props as { readonly placeholder?: unknown }).placeholder,
            ),
        (visible) => {
            setPlaceholderFilled(visible);
        },
    );
    const rest = omit(props, "unstyled");
    let element: HTMLInputElement | undefined;
    // Zag adds the tag on the delimiter without taking it into its input value, so the input is
    // given that value back rather than keep the delimiter. Keeping `value` out of the spread
    // avoids Solid overwriting an uncommitted edit while still syncing machine updates.
    createEffect(
        () => api().inputValue,
        (next) => {
            if (element && element.value !== next) element.value = next;
        },
    );
    const commit = (
        event: InputEvent & { currentTarget: HTMLInputElement },
    ) => {
        const input = event.currentTarget;
        onSettled(() => {
            const next = inputValue();
            if (input.value !== next) input.value = next;
        });
    };
    return scope.render("input", {
        element: "input",
        ref: (node) => {
            element = node as HTMLInputElement;
            const next = inputValue();
            if (element.value !== next) element.value = next;
        },
        machine: () => {
            const { value: _, ...inputProps } = api().getInputProps() as Record<
                string,
                unknown
            >;
            return combinePartProps([inputProps, { onInput: commit }]);
        },
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The floating label: a `<label>` for the input. */
function Label(props: TagsInputPartProps): JSX.Element {
    const { scope, api } = context.use("Label");
    const rest = omit(props, "unstyled");
    return scope.render("label", {
        element: "label",
        machine: () => api().getLabelProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

const icon = (part: "leadingIcon" | "trailingIcon", name: string) =>
    function Icon(props: TagsInputIconProps): JSX.Element {
        const { scope } = context.use(name);
        const rest = omit(props, "unstyled", "mirror");
        return scope.render(part, {
            element: "span",
            machine: () => ({ "aria-hidden": "true" }),
            states: () => ({ mirrored: props.mirror }),
            unstyled: () => props.unstyled,
            props: rest,
        });
    };

/** An icon at the start of the field. Turn on Root's `leadingIcon` with it. */
const LeadingIcon = icon("leadingIcon", "LeadingIcon");
/** An icon at the end of the field. Turn on Root's `trailingIcon` with it. */
const TrailingIcon = icon("trailingIcon", "TrailingIcon");

/** Helper text under the field. While Root has an `error`, it shows the error instead. */
function SupportingText(props: TagsInputPartProps): JSX.Element {
    const { scope, error } = context.use("SupportingText");
    return renderErrorSupportingText(scope, error, props);
}

/** An input chip for one value: the machine's tag, which the arrow keys and Backspace highlight
 *  and its remove button removes. */
function Chip(props: TagsInputChipProps): JSX.Element {
    const { chips, api, sources } = context.use("Chip");
    const item = () => ({
        index: props.index,
        value: props.value,
        disabled: props.disabled,
    });
    const source = sources.item(
        () => api().getItemState(item()).id,
        () => props.interactionSource,
    );
    const rest = omit(
        props,
        "unstyled",
        "value",
        "index",
        "disabled",
        "interactionSource",
    );
    return (
        <chipContext.Provider value={{ item }}>
            {/* Zag's item, unstyled around the chip, keeps focus in it from blurring the field. */}
            <div {...(api().getChipItemProps(item()) as object)}>
                {chips.render("root", {
                    element: "div",
                    interactionSource: source,
                    machine: () => api().getChipProps(item()),
                    states: () => ({
                        hover: api().getItemState(item()).highlighted,
                    }),
                    unstyled: () => props.unstyled,
                    props: rest,
                })}
            </div>
        </chipContext.Provider>
    );
}

/** The 48px touch target around a chip. Empty. */
function ChipTouchTarget(props: TagsInputPartProps): JSX.Element {
    const { chips } = context.use("ChipTouchTarget");
    const rest = omit(props, "unstyled");
    return chips.render("touchTarget", {
        element: "span",
        unstyled: () => props.unstyled,
        props: rest,
    });
}

const decoration = (part: "avatar" | "icon", name: string, optional = false) =>
    function Decoration(props: TagsInputIconProps): JSX.Element {
        const { chips, api } = context.use(name);
        const rest = omit(props, "unstyled", "mirror");
        return chips.render(part, {
            element: "span",
            machine: () => api().getChipDecorationProps(),
            states: () => ({ mirrored: props.mirror }),
            unstyled: () => props.unstyled,
            props: rest,
            optional,
        });
    };

/** A chip's leading avatar (an image or initials), round. Render it only when there's one. */
const ChipAvatar = decoration("avatar", "ChipAvatar");
/** A chip's leading icon, when it has no avatar. Render it only when there's one. */
const ChipIcon = decoration("icon", "ChipIcon");
const OptionalChipIcon = decoration("icon", "ChipIcon", true);

/** A chip's text: its value, unless given other children. */
function ChipLabel(props: TagsInputPartProps): JSX.Element {
    const { chips, api } = context.use("ChipLabel");
    const { item } = chipContext.use("ChipLabel");
    const merged = merge(omit(props, "unstyled"), {
        get children() {
            return props.children ?? item().value;
        },
    });
    return chips.render("label", {
        element: "span",
        machine: () => api().getChipLabelProps(item()),
        unstyled: () => props.unstyled,
        props: merged,
    });
}

/** A chip's remove button: a surface with its own source. Zag names it from the value. */
function ChipRemove(
    props: TagsInputPartProps & InteractionSourceProps,
): JSX.Element {
    const { chips, api } = context.use("ChipRemove");
    const { item } = chipContext.use("ChipRemove");
    return chips.render(
        "remove",
        useMachineButton(
            props,
            () => [
                api().getChipRemoveProps(item()) as Readonly<
                    Record<string, unknown>
                >,
            ],
            () => api().getItemState(item()).disabled,
        ),
    );
}

/** The ready-made tags input's props: Root's, with `class`, `style`, and `slotProps` keyed by
 *  part, and the label, supporting text, icons, and chips' content. */
export interface TagsInputProps
    extends
        Omit<
            TagsInputRootProps,
            | keyof SlotKeyedProps<Anatomy>
            | "children"
            | "leadingIcon"
            | "trailingIcon"
        >,
        SlotKeyedProps<Anatomy>,
        TagsInputContentProps<JSX.Element> {}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    ...TAGS_INPUT_CONTENT_PROPS,
] as const;

// Inside Root, so it can read the values and whether an error shows.
function Content(props: {
    readonly own: TagsInputProps;
    readonly slots: (part: string) => PartProps;
    readonly leadingIcon: IconSlot;
    readonly trailingIcon: IconSlot;
}): JSX.Element {
    const { api, error } = context.use("Root");
    // oxlint-disable-next-line solid/reactivity -- the parent's own props, passed once and never replaced
    const own = props.own;
    const avatar = (value: string) => own.chipAvatar?.(value);
    const chipIcon = (value: string) => own.chipIcon?.(value);
    const chip = createSlotProps({
        get class() {
            return own.chipProps?.class;
        },
        get style() {
            return own.chipProps?.style;
        },
        get slotProps() {
            return own.chipProps?.slotProps;
        },
    } as SlotKeyedProps<typeof inputChipAnatomy>);
    const chipRoot = chip("root");
    const chipTouchTarget = chip("touchTarget");
    const chipAvatar = chip("avatar");
    const chipIconPart = chip("icon");
    const chipLabel = chip("label");
    const chipRemove = chip("remove");
    const supportingTextContent = createMemo(() => own.supportingText);
    return (
        <>
            <Container {...props.slots("container")}>
                <Show when={isPresent(props.leadingIcon.content())}>
                    <LeadingIcon
                        {...props.slots("leadingIcon")}
                        ref={props.leadingIcon.ref(props.slots("leadingIcon"))}
                    >
                        {props.leadingIcon.content()}
                    </LeadingIcon>
                </Show>
                <For each={api().value}>
                    {(value, index) => (
                        <Chip {...chipRoot} value={value} index={index()}>
                            <ChipTouchTarget {...chipTouchTarget} />
                            <Present
                                value={avatar(value)}
                                fallback={
                                    <OptionalChipIcon {...chipIconPart}>
                                        {chipIcon(value)}
                                    </OptionalChipIcon>
                                }
                            >
                                {(content) => (
                                    <ChipAvatar {...chipAvatar}>
                                        {content()}
                                    </ChipAvatar>
                                )}
                            </Present>
                            <ChipLabel {...chipLabel} />
                            <ChipRemove {...chipRemove}>
                                <Present
                                    value={own.removeIcon}
                                    fallback={<TagsInputRemoveIcon />}
                                />
                            </ChipRemove>
                        </Chip>
                    )}
                </For>
                <Input {...props.slots("input")} />
                <Label {...props.slots("label")}>{own.label}</Label>
                <Show when={isPresent(props.trailingIcon.content())}>
                    <TrailingIcon
                        {...props.slots("trailingIcon")}
                        ref={props.trailingIcon.ref(
                            props.slots("trailingIcon"),
                        )}
                    >
                        {props.trailingIcon.content()}
                    </TrailingIcon>
                </Show>
            </Container>
            <Show
                when={
                    isPresent(supportingTextContent()) || error() !== undefined
                }
            >
                <SupportingText {...props.slots("supportingText")}>
                    {supportingTextContent()}
                </SupportingText>
            </Show>
        </>
    );
}

/** The ready-made tags input: every part, in the preset's structure, with a chip per value; the
 *  icons and supporting text only when given (or while an error shows). */
function ReadyMade(props: TagsInputProps): JSX.Element {
    const slots = createSlotProps(props) as (part: string) => PartProps;
    const own = omit(props, ...READY_MADE_PROPS) as TagsInputRootProps;
    // The root's slot props are an element's, whose `id` also takes `false`.
    const root = slots("root") as object;
    const leadingIcon = createIconSlot(() => props.leadingIcon);
    const trailingIcon = createIconSlot(() => props.trailingIcon);
    return (
        <Root
            {...own}
            leadingIcon={isPresent(leadingIcon.content()) || undefined}
            trailingIcon={isPresent(trailingIcon.content()) || undefined}
            {...root}
        >
            <Content
                own={props}
                slots={slots}
                leadingIcon={leadingIcon}
                trailingIcon={trailingIcon}
            />
        </Root>
    );
}

/** Material's input chips in a text field. Use it ready-made, `<TagsInput label="Tags"
 *  defaultValue={["red"]} />`, or compose its parts under `TagsInput.Root`: `Container`,
 *  `LeadingIcon`, a `Chip` per value (with `ChipTouchTarget`, `ChipAvatar` or `ChipIcon`,
 *  `ChipLabel`, and `ChipRemove`), `Input`, `Label`, `TrailingIcon`, and `SupportingText`. */
export const TagsInput = Object.assign(ReadyMade, {
    Root,
    Container,
    LeadingIcon,
    Input,
    Label,
    TrailingIcon,
    SupportingText,
    Chip,
    ChipTouchTarget,
    ChipAvatar,
    ChipIcon,
    ChipLabel,
    ChipRemove,
});
