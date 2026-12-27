// What the text field and the text area share: Root on pureform's text field machine, the
// field's parts as the preset draws them (a container holding the optional icons and affixes,
// the native input or text area, and the floating label, then the supporting text and the
// counter), and the ready-made component over them. Each component builds its own from
// `createTextInput`.

import type { textAreaAnatomy, textFieldAnatomy } from "@pureform/anatomy";
import {
    hasVisiblePlaceholder,
    isPresent,
    TEXT_FIELD_AFFIX_PROPS,
    TEXT_FIELD_CONTENT_PROPS,
} from "@pureform/binding-core";
import type {
    TextFieldAffixProps,
    TextFieldBehaviorProps,
    TextFieldContentProps,
} from "@pureform/binding-core";
import {
    attachTextFieldWeb,
    connectTextFieldWeb,
    syncTextFieldWeb,
    syncTextInput,
    textFieldMachineProps,
    textFieldNativeDefault,
} from "@pureform/binding-web";
import type { TextFieldWebApi } from "@pureform/binding-web";
import {
    normalizeSolidProps,
    partRef,
    useMachine,
} from "@pureform/fsm-solid-web";
import * as textField from "@pureform/machines/text-field";
import type { Selection } from "@pureform/styling";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createEffect,
    createMemo,
    createSignal,
    createUniqueId,
    flush,
    merge,
    omit,
    Show,
    untrack,
} from "solid-js";

import { useControllable } from "./controllable";
import { useFormReset } from "./form";
import { createPartContext } from "./part-context";
import { createIconSlot, createSlotProps, useComponent } from "./parts";
import type { ComponentScope, IconSlot, SlotKeyedProps } from "./parts";
import { combinePartProps } from "./props";
import type { PartProps } from "./props";
import { useDirection } from "./provider";
import { textareaServerProps } from "./textarea-props";

type Anatomy = typeof textFieldAnatomy | typeof textAreaAnatomy;

/** What Root shares with its parts. */
interface TextInputContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<TextFieldWebApi>;
    readonly setInput: (input: HTMLInputElement | HTMLTextAreaElement) => void;
    /** A secure field: the trailing icon is the visibility toggle. */
    readonly secure: Accessor<boolean>;
    /** Whether the input shows a visible placeholder, so the floating label stays lifted. */
    readonly rootPlaceholderFilled: Accessor<boolean>;
    readonly placeholderFilled: Accessor<boolean>;
    readonly setPlaceholderFilled: (filled: boolean) => void;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface TextInputPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** An icon part's props: a part's, and `mirror` to flip it under `rtl`. */
export interface TextInputIconProps extends TextInputPartProps {
    readonly mirror?: boolean | undefined;
}

/** How one text input differs from the other. */
interface TextInputConfig<A extends Anatomy> {
    /** The component's name, for warnings and errors: `"TextField"`. */
    readonly component: string;
    readonly anatomy: A;
    /** The native element the input part renders. */
    readonly element: "input" | "textarea";
    /** Root's own props, kept off its element. */
    readonly rootProps: readonly string[];
    /** The ready-made component's props that go on the input. */
    readonly inputProps: readonly string[];
    readonly selection: (props: never) => Selection<A["name"]>;
    /** Whether the ready-made component renders prefix and suffix text (the text field). */
    readonly affixes?: boolean | undefined;
}

type RootProps = TextFieldBehaviorProps & {
    readonly as?: ValidComponent | undefined;
    readonly testId?: unknown;
    readonly unstyled?: unknown;
    readonly leadingIcon?: boolean | undefined;
    readonly trailingIcon?: boolean | undefined;
    readonly prefixText?: boolean | undefined;
    readonly suffixText?: boolean | undefined;
    readonly secure?: boolean | undefined;
};

type ReadyMadeProps = Omit<
    RootProps,
    "leadingIcon" | "trailingIcon" | "prefixText" | "suffixText"
> &
    SlotKeyedProps<Anatomy> &
    TextFieldContentProps<JSX.Element> &
    TextFieldAffixProps<JSX.Element>;

/** The icon a secure field's toggle shows unless given another: Material's visibility icon,
 *  crossed out while the text shows. */
const VisibilityIcon = (props: { readonly off: boolean }): JSX.Element => (
    <svg
        viewBox="0 0 24 24"
        width="1em"
        height="1em"
        fill="currentColor"
        aria-hidden="true"
    >
        <path d="M12 5C7 5 2.7 8.1 1 12.5 2.7 16.9 7 20 12 20s9.3-3.1 11-7.5C21.3 8.1 17 5 12 5zm0 12.5a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
        <Show when={props.off}>
            <path d="M3.3 2 2 3.3l18.7 18.7 1.3-1.3z" />
        </Show>
    </svg>
);

/** Builds a text input's parts and ready-made component. */
export function createTextInput<A extends Anatomy>(config: TextInputConfig<A>) {
    const context = createPartContext<TextInputContextValue>(config.component);

    /** The field's root, a `<div>` around the container and the supporting text. */
    function Root(props: RootProps & PartProps): JSX.Element {
        const id = createUniqueId();
        const dir = useDirection();
        const value = useControllable<"value", string>(
            config.component,
            "value",
            props,
        );
        const [input, setInputSignal] = createSignal<
            HTMLInputElement | HTMLTextAreaElement | undefined
        >(undefined, { ownedWrite: true });
        const service = useMachine(textField.machine, () => ({
            id,
            dir: dir(),
            ...textFieldMachineProps(props),
            ...value.machineProps(),
        }));
        const inputPartRef = partRef(service, "input");
        const setInput = (el: HTMLInputElement | HTMLTextAreaElement) => {
            setInputSignal(el);
            inputPartRef(el);
        };
        createEffect(
            () => service,
            (s) => attachTextFieldWeb(s),
        );
        const api = createMemo(() =>
            connectTextFieldWeb(service, normalizeSolidProps),
        );
        createEffect(api, () => {
            syncTextFieldWeb(service);
        });
        useFormReset(input, {
            resetsTo: () => textFieldNativeDefault(value.resetsTo()),
            onBeforeReset: value.beforeReset,
            onReset: () =>
                value.reset(() =>
                    service.send({
                        type: "RESET",
                        value: value.defaultValue ?? "",
                    }),
                ),
        });
        const scope = useComponent(config.anatomy as Anatomy, {
            selection: () =>
                config.selection(props as never) as Selection<Anatomy["name"]>,
            testId: () => props.testId as never,
            unstyled: () => props.unstyled as never,
        });
        const rest = omit(
            props as Record<string, unknown>,
            "as",
            ...config.rootProps,
        );
        const [placeholderFilled, setPlaceholderFilled] = createSignal(false);
        return (
            <context.Provider
                value={{
                    scope,
                    api,
                    setInput,
                    secure: () => !!props.secure,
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
                    props: rest,
                })}
            </context.Provider>
        );
    }

    /** The filled or outlined box holding the icons, the input, and the label. It reads its
     *  states from the input inside it. */
    function Container(props: TextInputPartProps): JSX.Element {
        const { scope, api, rootPlaceholderFilled, placeholderFilled } =
            context.use("Container");
        const rest = omit(props, "unstyled");
        return scope.render("container", {
            element: "div",
            states: () => ({
                filled:
                    api().filled ||
                    rootPlaceholderFilled() ||
                    placeholderFilled(),
            }),
            unstyled: () => props.unstyled,
            props: rest,
        });
    }

    /** The native input or text area: it takes the typing, submits with the form, and validates.
     *  The label names it. */
    function Input(props: TextInputPartProps): JSX.Element {
        const { scope, api, setInput, setPlaceholderFilled } =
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
        // The browser shows the typed text before the machine hears of it. Once the machine has
        // sent the change and the owner's update has applied, the input is put back to the
        // machine's value, so a controlled field the owner didn't change doesn't move.
        const onInput = (event: InputEvent) => {
            const element = event.currentTarget as
                | HTMLInputElement
                | HTMLTextAreaElement;
            queueMicrotask(() => {
                flush();
                syncTextInput(
                    element,
                    untrack(() => api().value),
                );
            });
        };
        const rest = omit(props, "unstyled");
        return scope.render("input", {
            element: config.element,
            machine: () =>
                combinePartProps([
                    (config.element === "textarea"
                        ? textareaServerProps(
                              api().getTextAreaProps() as Readonly<
                                  Record<string, unknown>
                              >,
                          )
                        : api().getInputProps()) as Readonly<
                        Record<string, unknown>
                    >,
                    { onInput },
                ]),
            ref: (element) =>
                setInput(element as HTMLInputElement | HTMLTextAreaElement),
            unstyled: () => props.unstyled,
            props: rest,
        });
    }

    /** The floating label: a `<label>` for the input. */
    function Label(props: TextInputPartProps): JSX.Element {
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
        function Icon(props: TextInputIconProps): JSX.Element {
            const { scope, api, secure } = context.use(name);
            // A secure field's trailing icon is the button that shows or hides the text.
            // The element is chosen once, as `secure` is a field's kind rather than its state.
            const toggles = untrack(() => part === "trailingIcon" && secure());
            const rest = omit(props, "unstyled", "mirror");
            return scope.render(part, {
                element: toggles ? "button" : "span",
                machine: () =>
                    toggles
                        ? (api().getVisibilityTriggerProps() as Record<
                              string,
                              unknown
                          >)
                        : { "aria-hidden": "true" },
                states: () => ({ mirrored: props.mirror }),
                unstyled: () => props.unstyled,
                props: rest,
            });
        };

    /** An icon at the start of the field. Turn on Root's `leadingIcon` with it. */
    const LeadingIcon = icon("leadingIcon", "LeadingIcon");
    /** An icon at the end of the field. Turn on Root's `trailingIcon` with it. In a `secure`
     *  field it is the button that shows or hides the text. */
    const TrailingIcon = icon("trailingIcon", "TrailingIcon");

    const affix = (part: "prefixText" | "suffixText", name: string) =>
        function Affix(props: TextInputPartProps): JSX.Element {
            const { scope, api } = context.use(name);
            const rest = omit(props, "unstyled");
            return scope.render(part as never, {
                element: "span",
                machine: () =>
                    part === "prefixText"
                        ? api().getPrefixTextProps()
                        : api().getSuffixTextProps(),
                unstyled: () => props.unstyled,
                props: rest,
            });
        };

    /** Text before the input, shown once the label floats. Turn on Root's `prefixText` with it. */
    const PrefixText = affix("prefixText", "PrefixText");
    /** Text after the input, shown once the label floats. Turn on Root's `suffixText` with it. */
    const SuffixText = affix("suffixText", "SuffixText");

    /** The character count, `3 / 20` under Root's `counterMax`, at the end of the supporting
     *  text's line. It turns to the error color once the value is longer. */
    function Counter(props: TextInputPartProps): JSX.Element {
        const { scope, api } = context.use("Counter");
        const children = {
            get children() {
                return props.children ?? api().counterText;
            },
        };
        const merged = merge(omit(props, "unstyled"), children);
        return scope.render("counter", {
            element: "span",
            machine: () => api().getCounterProps(),
            unstyled: () => props.unstyled,
            props: merged,
        });
    }

    /** Helper text under the field. While the field has an error, it shows the error instead. */
    function SupportingText(props: TextInputPartProps): JSX.Element {
        const { scope, api } = context.use("SupportingText");
        const children = {
            get children() {
                return api().errorText ?? props.children;
            },
        };
        const merged = merge(omit(props, "unstyled"), children);
        return scope.render("supportingText", {
            element: "span",
            machine: () => api().getSupportingTextProps(),
            unstyled: () => props.unstyled,
            props: merged,
        });
    }

    const readyMadeOwn = [
        "class",
        "style",
        "slotProps",
        ...TEXT_FIELD_CONTENT_PROPS,
        ...TEXT_FIELD_AFFIX_PROPS,
        ...config.inputProps,
    ] as const;

    // Inside Root, so it can read whether an error shows.
    function Content(props: {
        readonly own: ReadyMadeProps;
        readonly slots: (part: string) => PartProps;
        readonly leadingIcon: IconSlot;
        readonly trailingIcon: IconSlot;
        readonly prefixText: Accessor<JSX.Element>;
        readonly suffixText: Accessor<JSX.Element>;
    }): JSX.Element {
        const { api, secure } = context.use("Root");
        // oxlint-disable-next-line solid/reactivity -- the parent's own props, passed once and never replaced
        const own = props.own;
        // oxlint-disable-next-line solid/reactivity -- the parent's slot props function, passed once and never replaced
        const slots = props.slots;
        const container = slots("container");
        const leadingIcon = slots("leadingIcon");
        const prefixText = slots("prefixText");
        const suffixText = slots("suffixText");
        const counter = slots("counter");
        const input = slots("input");
        const label = slots("label");
        const trailingIcon = slots("trailingIcon");
        const supportingText = slots("supportingText");
        const supportingTextContent = createMemo(() => own.supportingText);
        const showsSupporting = createMemo(
            () =>
                isPresent(supportingTextContent()) ||
                api().errorText !== undefined,
        );
        const inputProps = () => {
            const picked: Record<string, unknown> = {};
            for (const key of config.inputProps)
                picked[key] = (own as Record<string, unknown>)[key];
            if (showsSupporting() && picked["aria-describedby"] === undefined)
                picked["aria-describedby"] = api().supportingTextId;
            return picked;
        };
        const supporting = () => (
            <Show when={showsSupporting()}>
                <SupportingText {...supportingText}>
                    {supportingTextContent()}
                </SupportingText>
            </Show>
        );
        return (
            <>
                <Container {...container}>
                    <Show when={isPresent(props.leadingIcon.content())}>
                        <LeadingIcon
                            mirror={own.mirrorLeadingIcon}
                            {...leadingIcon}
                            ref={props.leadingIcon.ref(leadingIcon)}
                        >
                            {props.leadingIcon.content()}
                        </LeadingIcon>
                    </Show>
                    <Show
                        when={config.affixes && isPresent(props.prefixText())}
                    >
                        <PrefixText {...prefixText}>
                            {props.prefixText()}
                        </PrefixText>
                    </Show>
                    <Input {...inputProps()} {...input} />
                    <Show
                        when={config.affixes && isPresent(props.suffixText())}
                    >
                        <SuffixText {...suffixText}>
                            {props.suffixText()}
                        </SuffixText>
                    </Show>
                    <Label {...label}>{own.label}</Label>
                    <Show
                        when={
                            isPresent(props.trailingIcon.content()) || secure()
                        }
                    >
                        <TrailingIcon
                            mirror={own.mirrorTrailingIcon}
                            {...trailingIcon}
                            ref={props.trailingIcon.ref(trailingIcon)}
                        >
                            {isPresent(props.trailingIcon.content()) ? (
                                props.trailingIcon.content()
                            ) : (
                                <VisibilityIcon off={api().revealed} />
                            )}
                        </TrailingIcon>
                    </Show>
                </Container>
                {supporting()}
                <Show when={api().counterText !== undefined}>
                    <Counter {...counter} />
                </Show>
            </>
        );
    }

    /** The ready-made field: every part, in the preset's structure; the icons and supporting text
     *  only when given (or while an error shows). */
    function ReadyMade(props: ReadyMadeProps): JSX.Element {
        const slots = createSlotProps(props) as (part: string) => PartProps;
        const own = omit(
            props as Record<string, unknown>,
            ...readyMadeOwn,
        ) as RootProps;
        // The root's slot props are an element's, whose `id` also takes `false`.
        const root = slots("root") as object;
        const leadingIcon = createIconSlot(() => props.leadingIcon);
        const trailingIcon = createIconSlot(() => props.trailingIcon);
        const prefixText = createMemo(() =>
            config.affixes ? props.prefixText : undefined,
        );
        const suffixText = createMemo(() =>
            config.affixes ? props.suffixText : undefined,
        );
        return (
            <Root
                {...own}
                leadingIcon={isPresent(leadingIcon.content()) || undefined}
                trailingIcon={
                    isPresent(trailingIcon.content()) ||
                    !!props.secure ||
                    undefined
                }
                prefixText={
                    (config.affixes && isPresent(prefixText())) || undefined
                }
                suffixText={
                    (config.affixes && isPresent(suffixText())) || undefined
                }
                {...root}
            >
                <Content
                    own={props}
                    slots={slots}
                    leadingIcon={leadingIcon}
                    trailingIcon={trailingIcon}
                    prefixText={prefixText}
                    suffixText={suffixText}
                />
            </Root>
        );
    }

    return {
        ReadyMade,
        parts: {
            Root,
            Container,
            LeadingIcon,
            PrefixText,
            Input,
            SuffixText,
            Label,
            TrailingIcon,
            SupportingText,
            Counter,
        },
    };
}
