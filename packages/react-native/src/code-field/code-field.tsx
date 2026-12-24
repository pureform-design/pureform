// The code field: a row of single-character cells for a verification code, a one-time code or a
// PIN. React Native has no Zag machine, so binding-core's arithmetic runs here: typing a
// character fills its cell and moves on, Backspace removes one and moves back, and pasting a
// whole code (or the platform's one-time code) fills every cell, as Zag's pin input does on the
// web.

import { codeFieldAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import {
    CODE_FIELD_LENGTH,
    codeFieldCellLabel,
    codeFieldSelection,
    isPresent,
} from "@pureform/binding-core";
import type {
    CodeFieldBehaviorProps,
    CodeFieldCellInstance,
    CodeFieldContentProps,
    CodeFieldInstances,
    CodeFieldPart,
    CodeFieldVariantProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as pinInput from "@pureform/machines/pin-input";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Platform } from "react-native";
import type { TextInputKeyPressEvent } from "react-native";

import { testIdOf, withEngine } from "../parts";
import { useNativeSlotReader } from "../slot-props";
import type { NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";

/** What each part renders as, for its keyed `style` and `slotProps`; React Native's own
 *  `TextInput` props for every cell go in `slotProps.input`. */
export interface CodeFieldHosts {
    readonly root: "View";
    readonly label: "Text";
    readonly control: "View";
    readonly input: "TextInput";
    readonly supportingText: "Text";
}

export interface CodeFieldProps
    extends
        CodeFieldVariantProps,
        Pick<
            CodeFieldBehaviorProps,
            | "value"
            | "defaultValue"
            | "onValueChange"
            | "onValueComplete"
            | "length"
            | "type"
            | "otp"
            | "mask"
            | "blurOnComplete"
            | "placeholder"
            | "disabled"
            | "invalid"
            | "error"
            | "readOnly"
            | "cellLabel"
        >,
        CodeFieldContentProps<ReactNode>,
        NativeSlotProps<CodeFieldHosts, CodeFieldInstances> {
    /** A prefix for every part's test id (`otp` → `otp-input`), or ids by part. */
    readonly testId?: TestIdOverride<CodeFieldPart> | undefined;
}

// A cell's input, as far as moving focus goes.
interface Focusable {
    focus(): void;
    blur(): void;
}

const id = (part: CodeFieldPart, props: CodeFieldProps) =>
    testIdOf(codeFieldAnatomy, part, props.testId);

interface CellOptions {
    readonly props: CodeFieldProps;
    readonly index: number;
    readonly length: number;
    readonly value: string;
    readonly invalid: boolean;
    /** Whether Tab reaches it: the focused cell, else the first empty one. */
    readonly tabStop: boolean;
    readonly inputRef: (input: Focusable | null) => void;
    readonly onText: (text: string) => void;
    readonly onBackspace: () => void;
    readonly onFocus: () => void;
    readonly onBlur: () => void;
}

/** On the web, one cell is in the tab order (as the web's code field), and a disabled cell is
 *  `disabled` rather than `readonly` (React Native Web forwards it). */
const WEB = Platform.OS === "web";

// One cell, with its own states: the filled indicator and stroke follow its focus.
function CellImpl({ inputRef, ...options }: CellOptions): ReactNode {
    const nativeSlots = useNativeSlotReader("codeField");
    const { props, index } = options;
    const slot = nativeSlots(props);
    const cell: CodeFieldCellInstance | undefined = slot.each("input")
        ? { index, value: options.value }
        : undefined;
    const [focused, setFocused] = useState(false);
    const { styles: s, views: v } = useComponentSlots<CodeFieldPart>(
        "codeField",
        codeFieldSelection(props),
        {
            focus: focused,
            focusVisible: focused,
            filled: options.value !== "",
            invalid: options.invalid,
            disabled: props.disabled ?? false,
            ...(props.readOnly ? { readOnly: true } : {}),
        },
    );
    const numeric = (props.type ?? "numeric") === "numeric";
    return (
        <v.input.TextInput
            {...slot.props("input", cell)}
            ref={inputRef}
            value={options.value}
            onChangeText={slot.on(
                "input",
                "onChangeText",
                (text: string) => {
                    // The new character is what the cell didn't hold.
                    const typed =
                        text.length > 1 && text.startsWith(options.value)
                            ? text.slice(options.value.length)
                            : text;
                    if (typed === "") options.onBackspace();
                    else options.onText(typed);
                },
                cell,
            )}
            onKeyPress={slot.on(
                "input",
                "onKeyPress",
                (event: TextInputKeyPressEvent) => {
                    if (
                        event.nativeEvent.key === "Backspace" &&
                        options.value === ""
                    )
                        options.onBackspace();
                },
                cell,
            )}
            onFocus={slot.on(
                "input",
                "onFocus",
                () => {
                    setFocused(true);
                    options.onFocus();
                },
                cell,
            )}
            onBlur={slot.on(
                "input",
                "onBlur",
                () => {
                    setFocused(false);
                    options.onBlur();
                },
                cell,
            )}
            editable={!(props.disabled && !WEB) && !props.readOnly}
            {...(WEB
                ? ({
                      tabIndex: options.tabStop ? 0 : -1,
                      ...(props.disabled ? { disabled: true } : {}),
                  } as object)
                : {})}
            keyboardType={numeric ? "number-pad" : "default"}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry={props.mask ?? false}
            selectTextOnFocus
            placeholder={focused ? "" : (props.placeholder ?? "")}
            {...(props.otp
                ? {
                      autoComplete: "one-time-code",
                      textContentType: "oneTimeCode",
                  }
                : {})}
            aria-label={(props.cellLabel ?? codeFieldCellLabel)(
                index,
                options.length,
            )}
            aria-invalid={options.invalid}
            style={slot.style("input", s.input, cell)}
            testID={id("input", props)}
        />
    );
}

const Cell = withEngine(CellImpl, "CodeFieldCell");

function CodeFieldImpl(props: CodeFieldProps): ReactNode {
    const nativeSlots = useNativeSlotReader("codeField");
    const length = props.length ?? CODE_FIELD_LENGTH;
    const type = props.type ?? "numeric";
    const invalid = (props.invalid ?? false) || props.error !== undefined;
    const machineId = useId();
    const userEditing = useRef(false);
    const service = useMachine(pinInput.machine, {
        id: machineId,
        count: length,
        type,
        otp: props.otp,
        mask: props.mask,
        blurOnComplete: props.blurOnComplete,
        placeholder: props.placeholder,
        disabled: props.disabled,
        invalid,
        readOnly: props.readOnly,
        value: props.value,
        defaultValue: props.defaultValue,
        onValueChange: (details) =>
            props.onValueChange?.({
                value: [...details.value],
                valueAsString: details.valueAsString,
            }),
        onValueComplete: (details) => {
            if (!userEditing.current) return;
            props.onValueComplete?.({
                value: [...details.value],
                valueAsString: details.valueAsString,
            });
        },
    });
    const api = pinInput.createApi(service);
    const cells = api.value;
    const inputs = useRef<(Focusable | null)[]>([]);
    const prevFocusedIndex = useRef(api.focusedIndex);
    const [focusedCount, setFocusedCount] = useState(0);
    const [focusedAt, setFocusedAt] = useState<number>();
    const firstEmpty = cells.indexOf("");
    const tabStop =
        focusedAt ?? (firstEmpty === -1 ? cells.length - 1 : firstEmpty);

    const syncFocus = (prev: number) => {
        const next = service.context.get("focusedIndex");
        prevFocusedIndex.current = next;
        if (next === -1 && prev >= 0) {
            inputs.current[prev]?.blur();
        } else if (next >= 0 && next !== prev) {
            inputs.current[next]?.focus();
        }
    };

    useEffect(() => {
        const prev = prevFocusedIndex.current;
        const next = api.focusedIndex;
        prevFocusedIndex.current = next;
        if (next === -1 && prev >= 0 && api.complete && props.blurOnComplete) {
            inputs.current[prev]?.blur();
        }
    }, [api.focusedIndex, api.complete, props.blurOnComplete]);

    const { styles: s, views: v } = useComponentSlots<CodeFieldPart>(
        "codeField",
        codeFieldSelection(props),
        {
            focus: focusedCount > 0,
            focusVisible: focusedCount > 0,
            filled: cells.some((cell) => cell !== ""),
            invalid,
            disabled: props.disabled ?? false,
        },
    );
    const slot = nativeSlots(props);
    const supporting = props.error ?? props.supportingText;
    return (
        <v.root.View
            {...slot.props("root")}
            style={slot.style("root", s.root)}
            testID={id("root", props)}
        >
            {isPresent(props.label) ? (
                <v.label.Text
                    {...slot.props("label")}
                    selectable={false}
                    style={slot.style("label", s.label)}
                    testID={id("label", props)}
                >
                    {props.label}
                </v.label.Text>
            ) : null}
            <v.control.View
                {...slot.props("control")}
                style={slot.style("control", s.control)}
                testID={id("control", props)}
            >
                {cells.map((cell, index) => (
                    <Cell
                        key={index}
                        props={props}
                        index={index}
                        length={length}
                        value={cell}
                        invalid={invalid}
                        tabStop={index === tabStop}
                        inputRef={(input) => {
                            inputs.current[index] = input;
                        }}
                        onText={(text) => {
                            const prev = index;
                            if (service.context.get("focusedIndex") !== index) {
                                service.send({ type: "INPUT.FOCUS", index });
                            }
                            userEditing.current = true;
                            try {
                                service.send(
                                    text.length > 1
                                        ? {
                                              type: "INPUT.PASTE",
                                              index,
                                              value: text,
                                          }
                                        : {
                                              type: "INPUT.CHANGE",
                                              index,
                                              value: text,
                                          },
                                );
                            } finally {
                                userEditing.current = false;
                            }
                            syncFocus(prev);
                        }}
                        onBackspace={() => {
                            const prev = index;
                            if (service.context.get("focusedIndex") !== index) {
                                service.send({ type: "INPUT.FOCUS", index });
                            }
                            userEditing.current = true;
                            try {
                                service.send({
                                    type: "INPUT.BACKSPACE",
                                    index,
                                });
                            } finally {
                                userEditing.current = false;
                            }
                            syncFocus(prev);
                        }}
                        onFocus={() => {
                            setFocusedCount((n) => n + 1);
                            setFocusedAt(index);
                            prevFocusedIndex.current = index;
                            service.send({ type: "INPUT.FOCUS", index });
                        }}
                        onBlur={() => {
                            setFocusedCount((n) => Math.max(0, n - 1));
                            setFocusedAt((at) =>
                                at === index ? undefined : at,
                            );
                            if (service.context.get("focusedIndex") === index) {
                                prevFocusedIndex.current = -1;
                                service.send({ type: "INPUT.BLUR" });
                            }
                        }}
                    />
                ))}
            </v.control.View>
            {isPresent(supporting) ? (
                <v.supportingText.Text
                    {...slot.props("supportingText")}
                    style={slot.style("supportingText", s.supportingText)}
                    testID={id("supportingText", props)}
                >
                    {supporting}
                </v.supportingText.Text>
            ) : null}
        </v.root.View>
    );
}

/** A row of single-character cells for a verification code, a one-time code or a PIN:
 *  `<CodeField label="Code" length={6} otp />`. */
export const CodeField = withEngine(CodeFieldImpl, "CodeField");
