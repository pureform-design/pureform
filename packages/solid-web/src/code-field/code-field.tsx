// The code field: a row of single-character cells on Zag's pin input, for a verification code, a
// one-time code or a PIN. Root runs the machine and renders the hidden input the code submits
// with; the parts are the label above the cells, the control (the row), a cell per character, and
// the supporting text below. Typing moves to the next cell, Backspace clears and moves back, and
// pasting a whole code fills every cell.

import { codeFieldAnatomy } from "@pureform/anatomy";
import type { PartName } from "@pureform/anatomy";
import {
    CODE_FIELD_CONTENT_PROPS,
    CODE_FIELD_ROOT_PROPS,
    codeFieldSelection,
    isPresent,
} from "@pureform/binding-core";
import type {
    CodeFieldContentProps,
    CodeFieldInstances,
    CodeFieldRootOwnProps,
    CodeFieldValueDetails,
} from "@pureform/binding-core";
import {
    codeFieldMachineProps,
    connectPinInputWeb,
} from "@pureform/binding-web";
import type { PinInputWebApi } from "@pureform/binding-web";
import {
    normalizeSolidProps,
    useMachine as useFsmMachine,
} from "@pureform/fsm-solid-web";
import * as pinInput from "@pureform/machines/pin-input";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createMemo,
    createSignal,
    createUniqueId,
    For,
    merge,
    omit,
    onCleanup,
    Show,
} from "solid-js";

import { useControllable } from "../controllable";
import { renderErrorSupportingText } from "../error-supporting-text";
import { useFieldsetDisabled } from "../form";
import { createPartContext } from "../part-context";
import { createSlotProps, Present, useComponent } from "../parts";
import type { ComponentScope, SlotKeyedProps, SlotPropsOf } from "../parts";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof codeFieldAnatomy;

/** What Root shares with its parts. */
interface CodeFieldContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: Accessor<PinInputWebApi>;
    readonly error: Accessor<string | undefined>;
}

const context = createPartContext<CodeFieldContextValue>("CodeField");

/** Root's props: the variants and tokens, the machine's props (`value`, `length`, `type`, `otp`,
 *  `mask`, …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface CodeFieldRootProps
    extends
        Omit<PartProps, keyof CodeFieldRootOwnProps>,
        CodeFieldRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface CodeFieldPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** A cell's props: a part's, and its place in the row. */
export interface CodeFieldInputProps extends CodeFieldPartProps {
    readonly index: number;
}

/** The field's root, a `<div>` around the label, the cells, the supporting text, and the hidden
 *  input the code submits with. */
function Root(props: CodeFieldRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const value = useControllable<"value", string[], CodeFieldValueDetails>(
        "CodeField",
        "value",
        props,
    );
    const [hidden, setHidden] = createSignal<HTMLInputElement | undefined>(
        undefined,
        { ownedWrite: true },
    );
    const fieldsetDisabled = useFieldsetDisabled(hidden);
    const service = useFsmMachine(
        pinInput.machine,
        () =>
            ({
                id: props.id ?? id,
                dir: dir(),
                ...codeFieldMachineProps(props),
                disabled: props.disabled || fieldsetDisabled() || undefined,
                ...value.machineProps(),
            }) as pinInput.PinInputProps,
    );
    const api = createMemo(() =>
        connectPinInputWeb(service, normalizeSolidProps),
    );
    const scope = useComponent(codeFieldAnatomy, {
        selection: () => codeFieldSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    let connectorHiddenRef:
        | ((node: HTMLInputElement | null) => void)
        | undefined;
    const setHiddenInput = (el: HTMLInputElement) => {
        setHidden(el);
        connectorHiddenRef = api().getHiddenInputProps().ref as
            | ((node: HTMLInputElement | null) => void)
            | undefined;
        connectorHiddenRef?.(el);
    };
    onCleanup(() => connectorHiddenRef?.(null));
    const merged = merge(omit(props, "as", ...CODE_FIELD_ROOT_PROPS), {
        get children() {
            return (
                <>
                    {props.children}
                    <input
                        {...api().getHiddenInputProps()}
                        ref={setHiddenInput}
                    />
                </>
            );
        },
    });
    return (
        <context.Provider value={{ scope, api, error: () => props.error }}>
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                machine: () => api().getRootProps(),
                props: merged,
            })}
        </context.Provider>
    );
}

/** The label above the cells: a `<label>` that focuses the first empty cell. */
function Label(props: CodeFieldPartProps): JSX.Element {
    const { scope, api } = context.use("Label");
    const rest = omit(props, "unstyled");
    return scope.render("label", {
        element: "label",
        machine: () => api().getLabelProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** The row of cells. */
function Control(props: CodeFieldPartProps): JSX.Element {
    const { scope, api } = context.use("Control");
    const rest = omit(props, "unstyled");
    return scope.render("control", {
        element: "div",
        machine: () => api().getControlProps(),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** One cell: a native input for one character. */
function Input(props: CodeFieldInputProps): JSX.Element {
    const { scope, api } = context.use("Input");
    const rest = omit(props, "unstyled", "index");
    return scope.render("input", {
        element: "input",
        machine: () => api().getInputProps({ index: props.index }),
        unstyled: () => props.unstyled,
        props: rest,
    });
}

/** Helper text under the cells. While Root has an `error`, it shows the error instead. */
function SupportingText(props: CodeFieldPartProps): JSX.Element {
    const { scope, error } = context.use("SupportingText");
    return renderErrorSupportingText(scope, error, props);
}

/** The ready-made code field's props: Root's, with `class`, `style`, `slotProps` and `unstyled`
 *  keyed by part (`input`'s go on every cell, or by cell, `CodeFieldCellInstance`), and the label and supporting text as content. */
export interface CodeFieldProps
    extends
        Omit<CodeFieldRootProps, keyof SlotKeyedProps<Anatomy> | "children">,
        SlotKeyedProps<Anatomy, never, CodeFieldInstances>,
        CodeFieldContentProps<JSX.Element> {}

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    ...CODE_FIELD_CONTENT_PROPS,
] as const;

// Inside Root, so it can read the cells and whether an error shows.
function Content(props: {
    readonly own: CodeFieldProps;
    readonly slots: SlotPropsOf<PartName<Anatomy>, CodeFieldInstances>;
}): JSX.Element {
    const { api, error } = context.use("Root");
    // oxlint-disable-next-line solid/reactivity -- the parent's own props, passed once and never replaced
    const own = props.own;
    const supportingTextContent = createMemo(() => own.supportingText);
    return (
        <>
            <Present value={own.label}>
                {(label) => <Label {...props.slots("label")}>{label()}</Label>}
            </Present>
            <Control {...props.slots("control")}>
                <For each={api().items}>
                    {(index) => (
                        <Input
                            index={index}
                            {...props.slots("input", () => ({
                                index,
                                value: api().value[index] ?? "",
                            }))}
                        />
                    )}
                </For>
            </Control>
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

/** The ready-made code field: the label (when given), a cell per character, and the supporting
 *  text (when given, or while an error shows). */
function ReadyMade(props: CodeFieldProps): JSX.Element {
    const slots = createSlotProps<Anatomy, never, CodeFieldInstances>(props);
    const own = omit(props, ...READY_MADE_PROPS) as CodeFieldRootProps;
    const root = slots("root") as object;
    return (
        <Root {...own} {...root}>
            <Content own={props} slots={slots} />
        </Root>
    );
}

/** A row of single-character cells for a verification code, a one-time code or a PIN. Use it
 *  ready-made, `<CodeField label="Code" length={6} otp />`, or compose its parts under
 *  `CodeField.Root`: `Label`, `Control` with an `Input` per cell (`index`), and
 *  `SupportingText`. */
export const CodeField = Object.assign(ReadyMade, {
    Root,
    Label,
    Control,
    Input,
    SupportingText,
});
