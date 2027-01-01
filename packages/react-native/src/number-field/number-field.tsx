// The number field: a text field for a number with a decrement and an increment button at its end.
// Driven by @pureform/machines/number-input: locale parsing/formatting, clamping on blur, and
// press-and-hold spinning all live in the shared machine.

import { numberFieldAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import {
    isPresent,
    NUMBER_FIELD_FORMAT,
    NUMBER_FIELD_LABELS,
    numberFieldLocale,
    numberFieldPlaceholder,
    numberFieldSelection,
} from "@pureform/binding-core";
import type {
    IndicationProps,
    NumberFieldBehaviorProps,
    NumberFieldContentProps,
    NumberFieldPart,
    NumberFieldVariantProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as numberInput from "@pureform/machines/number-input";
import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { Platform } from "react-native";

import { IconSlot, iconSlot } from "../icon-style";
import { useIcon } from "../icons";
import { useSurfaceIndication } from "../indication";
import { testIdOf, withEngine } from "../parts";
import { useNativeSlotReader, withUnselectable } from "../slot-props";
import type { NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";

/** React Native Web draws a field that isn't editable as `readonly`; a disabled one is `disabled`
 *  there instead, as the web bindings draw it. */
const WEB = Platform.OS === "web";

const INDICATIONS = Object.fromEntries(
    numberFieldAnatomy.indication.map((entry) => [entry.trigger, entry]),
);

/** What each part renders as, for its keyed `style` and `slotProps`; React Native's own
 *  `TextInput` props go in `slotProps.input`. */
export interface NumberFieldHosts {
    readonly root: "View";
    readonly container: "View";
    readonly leadingIcon: "View";
    readonly prefixText: "Text";
    readonly suffixText: "Text";
    readonly input: "TextInput";
    readonly label: "Text";
    readonly control: "View";
    readonly decrementTrigger: "Pressable";
    readonly incrementTrigger: "Pressable";
    readonly supportingText: "Text";
}

export interface NumberFieldProps
    extends
        Omit<
            NumberFieldVariantProps,
            "leadingIcon" | "prefixText" | "suffixText"
        >,
        Pick<
            NumberFieldBehaviorProps,
            | "value"
            | "defaultValue"
            | "onValueChange"
            | "min"
            | "max"
            | "step"
            | "allowOverflow"
            | "allowMouseWheel"
            | "spinOnPress"
            | "locale"
            | "formatOptions"
            | "disabled"
            | "invalid"
            | "error"
            | "readOnly"
            | "placeholder"
            | "decrementLabel"
            | "incrementLabel"
        >,
        NumberFieldContentProps<ReactNode>,
        IndicationProps,
        NativeSlotProps<NumberFieldHosts> {
    /** A prefix for every part's test id (`qty` → `qty-input`), or ids by part. */
    readonly testId?: TestIdOverride<NumberFieldPart> | undefined;
}

interface TriggerOptions {
    readonly props: NumberFieldProps;
    readonly part: "decrementTrigger" | "incrementTrigger";
    readonly disabled: boolean;
    readonly onPressIn: () => void;
    readonly onPressOut: () => void;
    readonly children: ReactNode;
}

const id = (part: NumberFieldPart, props: NumberFieldProps) =>
    testIdOf(numberFieldAnatomy, part, props.testId);

// One button: press/release events feed the number-input machine's step & spin states.
function TriggerImpl(options: TriggerOptions): ReactNode {
    const nativeSlots = useNativeSlotReader("numberField");
    const { props, part, disabled } = options;
    const slot = nativeSlots(props);
    const indication = useSurfaceIndication(INDICATIONS[part]!, {
        indication: props.indication,
        disabled,
    });
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<NumberFieldPart>(
        "numberField",
        indication.select(
            numberFieldSelection({
                ...props,
                leadingIcon: isPresent(props.leadingIcon),
                prefixText: isPresent(props.prefixText),
                suffixText: isPresent(props.suffixText),
            }),
        ),
        indication.states(disabled ? { disabled: true } : {}),
    );
    const Slot = v[part];
    return (
        <Slot.Pressable
            {...slot.props(part)}
            {...slot.with(part, indication.handlers)}
            role="button"
            aria-label={
                part === "decrementTrigger"
                    ? (props.decrementLabel ?? NUMBER_FIELD_LABELS.decrement)
                    : (props.incrementLabel ?? NUMBER_FIELD_LABELS.increment)
            }
            disabled={disabled}
            onPressIn={slot.on(part, "onPressIn", (event: unknown) => {
                indication.handlers.onPressIn?.(event as never);
                if (disabled) return;
                options.onPressIn();
            })}
            onPressOut={slot.on(part, "onPressOut", (event: unknown) => {
                indication.handlers.onPressOut?.(event as never);
                options.onPressOut();
            })}
            style={slot.style(part, withUnselectable(s[part]))}
            testID={id(part, props)}
        >
            <IconSlot {...iconSlot(selected, part)} motion={s[part]}>
                {options.children}
            </IconSlot>
            {indication.layer(selected)}
        </Slot.Pressable>
    );
}

const Trigger = withEngine(TriggerImpl, "NumberFieldTrigger");

function NumberFieldIcon(props: {
    readonly role: "decrement" | "increment";
}): ReactNode {
    return useIcon("numberField", props.role, {
        semantic: props.role === "decrement" ? "remove" : "add",
        fallback: props.role === "decrement" ? "−" : "+",
    });
}

function NumberFieldImpl(props: NumberFieldProps): ReactNode {
    const nativeSlots = useNativeSlotReader("numberField");
    const generatedId = useId();
    const service = useMachine(numberInput.machine, {
        id: generatedId,
        ...(props.value !== undefined ? { value: props.value } : {}),
        ...(props.defaultValue !== undefined
            ? { defaultValue: props.defaultValue }
            : {}),
        ...(props.onValueChange !== undefined
            ? { onValueChange: props.onValueChange }
            : {}),
        ...(props.min !== undefined ? { min: props.min } : {}),
        ...(props.max !== undefined ? { max: props.max } : {}),
        ...(props.step !== undefined ? { step: props.step } : {}),
        ...(props.allowOverflow !== undefined
            ? {
                  allowOverflow: props.allowOverflow,
                  clampValueOnBlur: !props.allowOverflow,
              }
            : {}),
        ...(props.spinOnPress !== undefined
            ? { spinOnPress: props.spinOnPress }
            : {}),
        ...(props.allowMouseWheel !== undefined
            ? { allowMouseWheel: props.allowMouseWheel }
            : {}),
        locale: numberFieldLocale(props),
        formatOptions: props.formatOptions ?? NUMBER_FIELD_FORMAT,
        disabled: props.disabled ?? false,
        readOnly: props.readOnly ?? false,
        invalid: (props.invalid ?? false) || props.error !== undefined,
    });
    const api = numberInput.connect(service);
    const focused =
        service.state.matches("focused") ||
        (service.refs.get("focusedBeforeSpin") &&
            !service.state.matches("idle"));
    const shown = api.value;
    const number = api.valueAsNumber;
    const editable = !api.disabled && !api.readOnly;
    const inputRef = useRef<unknown>(null);
    const wheelState = useRef({ focused, editable });
    wheelState.current = { focused, editable };
    useEffect(() => {
        if (!WEB || !props.allowMouseWheel) return;
        const node = inputRef.current as EventTarget | null;
        if (!node || typeof node.addEventListener !== "function") return;
        const onWheel = (event: Event) => {
            const { focused: isFocused, editable: isEditable } =
                wheelState.current;
            if (!isFocused || !isEditable) return;
            const wheelEvent = event as WheelEvent;
            wheelEvent.preventDefault();
            service.send({
                type:
                    wheelEvent.deltaY < 0
                        ? "INPUT.INCREMENT"
                        : "INPUT.DECREMENT",
            });
        };
        node.addEventListener("wheel", onWheel, { passive: false });
        return () => node.removeEventListener("wheel", onWheel);
    }, [props.allowMouseWheel, service]);
    const invalid = api.invalid || props.error !== undefined;
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<NumberFieldPart>(
        "numberField",
        numberFieldSelection({
            ...props,
            leadingIcon: isPresent(props.leadingIcon),
            prefixText: isPresent(props.prefixText),
            suffixText: isPresent(props.suffixText),
        }),
        {
            focus: focused,
            focusVisible: focused,
            filled:
                shown !== "" ||
                (typeof props.placeholder === "string" &&
                    props.placeholder !== "" &&
                    props.placeholder !== " "),
            invalid,
            disabled: props.disabled ?? false,
            ...(props.readOnly ? { readOnly: true } : {}),
            ...(props.mirrorLeadingIcon ? { mirrored: true } : {}),
        },
    );
    const slot = nativeSlots(props);
    const affix = (part: "prefixText" | "suffixText", node: ReactNode) => {
        if (!isPresent(node)) return null;
        const Slot = v[part];
        return (
            <Slot.Text
                {...slot.props(part)}
                selectable={false}
                style={slot.style(part, s[part])}
                testID={id(part, props)}
            >
                {node}
            </Slot.Text>
        );
    };
    const supporting = props.error ?? props.supportingText;
    return (
        <v.root.View
            {...slot.props("root")}
            style={slot.style("root", s.root)}
            testID={id("root", props)}
        >
            <v.container.View
                {...slot.props("container")}
                style={slot.style("container", s.container)}
                testID={id("container", props)}
            >
                {isPresent(props.leadingIcon) ? (
                    <v.leadingIcon.View
                        {...slot.props("leadingIcon")}
                        style={slot.style("leadingIcon", s.leadingIcon)}
                        testID={id("leadingIcon", props)}
                    >
                        <IconSlot
                            {...iconSlot(selected, "leadingIcon")}
                            motion={s.leadingIcon}
                        >
                            {props.leadingIcon}
                        </IconSlot>
                    </v.leadingIcon.View>
                ) : null}
                {affix("prefixText", props.prefixText)}
                <v.input.TextInput
                    {...slot.props("input")}
                    ref={inputRef}
                    keyboardType="decimal-pad"
                    value={shown}
                    onChangeText={slot.on(
                        "input",
                        "onChangeText",
                        (next: string) =>
                            service.send({ type: "INPUT.CHANGE", value: next }),
                    )}
                    onFocus={slot.on("input", "onFocus", () =>
                        service.send({ type: "INPUT.FOCUS" }),
                    )}
                    onBlur={slot.on("input", "onBlur", () =>
                        service.send({ type: "INPUT.BLUR" }),
                    )}
                    editable={editable || (WEB && !!props.disabled)}
                    {...(WEB && props.disabled
                        ? ({ disabled: true } as object)
                        : {})}
                    placeholder={numberFieldPlaceholder(props.placeholder)}
                    role="spinbutton"
                    aria-valuemin={props.min}
                    aria-valuemax={props.max}
                    aria-valuenow={Number.isNaN(number) ? undefined : number}
                    {...(typeof props.label === "string"
                        ? { "aria-label": props.label }
                        : {})}
                    aria-invalid={invalid}
                    style={slot.style("input", s.input)}
                    testID={id("input", props)}
                />
                {affix("suffixText", props.suffixText)}
                <v.label.Text
                    {...slot.props("label")}
                    selectable={false}
                    pointerEvents="none"
                    style={slot.style("label", s.label)}
                    testID={id("label", props)}
                >
                    {props.label}
                </v.label.Text>
                <v.control.View
                    {...slot.props("control")}
                    role="group"
                    style={slot.style("control", s.control)}
                    testID={id("control", props)}
                >
                    <Trigger
                        props={props}
                        part="decrementTrigger"
                        disabled={!api.canDecrement}
                        onPressIn={() =>
                            service.send({
                                type: "TRIGGER.PRESS_DOWN",
                                hint: "decrement",
                            })
                        }
                        onPressOut={() =>
                            service.send({ type: "TRIGGER.PRESS_UP" })
                        }
                    >
                        {isPresent(props.decrementIcon) ? (
                            props.decrementIcon
                        ) : (
                            <NumberFieldIcon role="decrement" />
                        )}
                    </Trigger>
                    <Trigger
                        props={props}
                        part="incrementTrigger"
                        disabled={!api.canIncrement}
                        onPressIn={() =>
                            service.send({
                                type: "TRIGGER.PRESS_DOWN",
                                hint: "increment",
                            })
                        }
                        onPressOut={() =>
                            service.send({ type: "TRIGGER.PRESS_UP" })
                        }
                    >
                        {isPresent(props.incrementIcon) ? (
                            props.incrementIcon
                        ) : (
                            <NumberFieldIcon role="increment" />
                        )}
                    </Trigger>
                </v.control.View>
            </v.container.View>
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

/** A text field for a number, with decrement and increment buttons:
 *  `<NumberField label="Quantity" min={0} max={10} defaultValue="1" />`. The value is text in
 *  the locale; leaving the field clamps and formats it, and holding a button repeats. */
export const NumberField = withEngine(NumberFieldImpl, "NumberField");
