// The tags input: a text field whose values are input chips, laid before the input in the
// container's wrapping row. Submitting (or typing the delimiter) adds the typed text as a chip;
// Backspace on an empty input removes the last one, and each chip's remove button removes it.

import { inputChipAnatomy, tagsInputAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import {
    inputChipSelection,
    isPresent,
    tagsInputChipTestId,
    tagsInputFilled,
    tagsInputSelection,
} from "@pureform/binding-core";
import type {
    IndicationProps,
    InnerProps,
    InputChipPart,
    TagsInputBehaviorProps,
    TagsInputContentProps,
    TagsInputPart,
    TagsInputVariantProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as tagsInput from "@pureform/machines/tags-input";
import type { InstanceTokens } from "@pureform/styling";
import { useId } from "react";
import type { ReactNode } from "react";
import type { TextInputKeyPressEvent } from "react-native";

import { IconSlot, iconSlot } from "../icon-style";
import { ownText } from "../icon-style";
import { useIcon } from "../icons";
import { useSurfaceIndication } from "../indication";
import { testIdOf, withEngine } from "../parts";
import { resolveText } from "../resolve-text";
import { useNativeSlotReader, withUnselectable } from "../slot-props";
import type { NativeSlotProps } from "../slot-props";
import { useComponentSlots } from "../styles";

// The chip's and its remove button's.
const INDICATIONS = Object.fromEntries(
    inputChipAnatomy.indication.map((entry) => [entry.trigger, entry]),
);

/** What each part renders as, for its keyed `style` and `slotProps`. */
export interface TagsInputHosts {
    readonly root: "View";
    readonly container: "View";
    readonly leadingIcon: "View";
    readonly trailingIcon: "View";
    readonly input: "TextInput";
    readonly label: "Text";
    readonly supportingText: "Text";
}

/** What each part of a chip renders as. */
export interface InputChipHosts {
    readonly root: "Pressable";
    readonly touchTarget: "View";
    readonly avatar: "View";
    readonly icon: "View";
    readonly label: "Text";
    readonly remove: "Pressable";
}

export interface TagsInputProps
    extends
        Omit<TagsInputVariantProps, "leadingIcon" | "trailingIcon">,
        Pick<
            TagsInputBehaviorProps,
            | "value"
            | "defaultValue"
            | "onValueChange"
            | "disabled"
            | "invalid"
            | "error"
            | "readOnly"
            | "placeholder"
            | "max"
            | "maxLength"
            | "delimiter"
            | "allowDuplicates"
            | "validate"
            | "removeLabel"
        >,
        TagsInputContentProps<ReactNode>,
        IndicationProps,
        NativeSlotProps<TagsInputHosts> {
    /** Every chip's `tokens`, keyed `style` and `slotProps`, and `testId` (over the one from
     *  the field's). */
    readonly chipProps?:
        | InnerProps<
              {
                  readonly tokens?: InstanceTokens<"inputChip">;
                  readonly testId?: TestIdOverride<InputChipPart>;
              } & NativeSlotProps<InputChipHosts>
          >
        | undefined;
    /** A prefix for every part's test id (`tags` → `tags-input`), or ids by part. The chips'
     *  parts take the prefix too (`tags-chip-label`). */
    readonly testId?: TestIdOverride<TagsInputPart> | undefined;
}

interface ChipOptions {
    readonly props: TagsInputProps;
    readonly value: string;
    readonly onRemove: () => void;
}

const chipId = (part: InputChipPart, props: TagsInputProps) =>
    testIdOf(
        inputChipAnatomy,
        part,
        props.chipProps?.testId ?? tagsInputChipTestId(props.testId),
    );

function TagsInputRemoveIcon(): ReactNode {
    return useIcon("tagsInput", "remove", {
        semantic: "close",
        fallback: "✕",
    });
}

function RemoveImpl(options: ChipOptions): ReactNode {
    const nativeSlots = useNativeSlotReader("inputChip");
    const { props, value } = options;
    const slot = nativeSlots(props.chipProps);
    const indication = useSurfaceIndication(INDICATIONS["remove"]!, {
        indication: props.indication,
        disabled: props.disabled || props.readOnly,
    });
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<InputChipPart>(
        "inputChip",
        indication.select({
            ...inputChipSelection(props.chip),
            tokens: props.chipProps?.tokens,
        }),
        indication.states(props.disabled ? { disabled: true } : {}),
    );
    return (
        <v.remove.Pressable
            {...slot.props("remove")}
            {...slot.with("remove", indication.handlers)}
            role="button"
            aria-label={props.removeLabel?.(value) ?? `Delete tag ${value}`}
            disabled={props.disabled || props.readOnly}
            onPress={slot.on("remove", "onPress", options.onRemove)}
            style={slot.style("remove", withUnselectable(s.remove))}
            testID={chipId("remove", props)}
        >
            <IconSlot {...iconSlot(selected, "remove")} motion={s.remove}>
                {isPresent(props.removeIcon) ? (
                    props.removeIcon
                ) : (
                    <TagsInputRemoveIcon />
                )}
            </IconSlot>
            {indication.layer(selected)}
        </v.remove.Pressable>
    );
}

const Remove = withEngine(RemoveImpl, "TagsInputChipRemove");

function ChipImpl(options: ChipOptions): ReactNode {
    const nativeSlots = useNativeSlotReader("inputChip");
    const { props, value } = options;
    const slot = nativeSlots(props.chipProps);
    const indication = useSurfaceIndication(INDICATIONS["root"]!, {
        indication: props.indication,
        disabled: props.disabled,
    });
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<InputChipPart>(
        "inputChip",
        indication.select({
            ...inputChipSelection(props.chip),
            tokens: props.chipProps?.tokens,
        }),
        indication.states(props.disabled ? { disabled: true } : {}),
    );
    const avatar = props.chipAvatar?.(value);
    const icon = props.chipIcon?.(value);
    return (
        <v.root.Pressable
            {...slot.props("root")}
            {...slot.with("root", indication.handlers)}
            disabled={props.disabled}
            style={slot.style("root", withUnselectable(s.root))}
            testID={chipId("root", props)}
        >
            <v.touchTarget.View
                {...slot.props("touchTarget")}
                pointerEvents="none"
                style={slot.style("touchTarget", s.touchTarget)}
                testID={chipId("touchTarget", props)}
            />
            {isPresent(avatar) ? (
                <v.avatar.View
                    {...slot.props("avatar")}
                    style={slot.style("avatar", s.avatar)}
                    testID={chipId("avatar", props)}
                >
                    {resolveText(avatar, v.avatar, ownText(s.avatar))}
                </v.avatar.View>
            ) : isPresent(icon) ? (
                <v.icon.View
                    {...slot.props("icon")}
                    style={slot.style("icon", s.icon)}
                    testID={chipId("icon", props)}
                >
                    <IconSlot {...iconSlot(selected, "icon")} motion={s.icon}>
                        {icon}
                    </IconSlot>
                </v.icon.View>
            ) : null}
            <v.label.Text
                {...slot.props("label")}
                selectable={false}
                style={slot.style("label", s.label)}
                testID={chipId("label", props)}
            >
                {value}
            </v.label.Text>
            <Remove {...options} />
            {indication.layer(selected)}
        </v.root.Pressable>
    );
}

const Chip = withEngine(ChipImpl, "TagsInputChip");

function TagsInputImpl(props: TagsInputProps): ReactNode {
    const nativeSlots = useNativeSlotReader("tagsInput");
    const invalid = (props.invalid ?? false) || props.error !== undefined;
    const editable = !props.disabled && !props.readOnly;
    const machineId = useId();
    const service = useMachine(tagsInput.machine, {
        id: machineId,
        value: props.value,
        defaultValue: props.defaultValue ?? [],
        onValueChange: (details) =>
            props.onValueChange?.({ value: [...details.value] }),
        disabled: props.disabled,
        invalid,
        readOnly: props.readOnly,
        max: props.max,
        maxLength: props.maxLength,
        delimiter: props.delimiter ?? ",",
        allowDuplicates: props.allowDuplicates,
        validate: props.validate
            ? (details) =>
                  props.validate!({
                      inputValue: details.inputValue,
                      value: [...details.value],
                  })
            : undefined,
    });
    const api = tagsInput.createApi(service);
    const values = api.value;
    const text = api.inputValue;
    const focused = api.focused;
    const {
        styles: s,
        selected,
        views: v,
    } = useComponentSlots<TagsInputPart>(
        "tagsInput",
        tagsInputSelection({
            ...props,
            leadingIcon: isPresent(props.leadingIcon),
            trailingIcon: isPresent(props.trailingIcon),
        }),
        {
            focus: focused,
            focusVisible: focused,
            filled:
                tagsInputFilled(values.length, text) ||
                (typeof props.placeholder === "string" &&
                    props.placeholder !== "" &&
                    props.placeholder !== " "),
            invalid,
            disabled: props.disabled ?? false,
            ...(props.readOnly ? { readOnly: true } : {}),
        },
    );
    const id = (part: TagsInputPart) =>
        testIdOf(tagsInputAnatomy, part, props.testId);
    const slot = nativeSlots(props);

    const ensureFocused = () => {
        if (!service.context.get("focused")) {
            service.send({ type: "INPUT.FOCUS" });
        }
    };
    const onChangeText = (typed: string) => {
        ensureFocused();
        const delimiter = props.delimiter ?? ",";
        service.send({ type: "INPUT.CHANGE", value: typed });
        if (delimiter !== null && typed.split(delimiter).length > 1) {
            const trailing = typed.split(delimiter).at(-1) ?? "";
            if (service.context.get("inputValue") !== trailing) {
                service.send({ type: "INPUT.SET", value: trailing });
            }
        }
    };
    const remove = (index: number) =>
        service.send({ type: "TAG.DELETE", index });

    const icon = (part: "leadingIcon" | "trailingIcon", node: ReactNode) => {
        const Slot = v[part];
        return isPresent(node) ? (
            <Slot.View
                {...slot.props(part)}
                {...(part === "trailingIcon" ? { pointerEvents: "none" } : {})}
                style={slot.style(part, s[part])}
                testID={id(part)}
            >
                <IconSlot {...iconSlot(selected, part)} motion={s[part]}>
                    {node}
                </IconSlot>
            </Slot.View>
        ) : null;
    };
    const supporting = props.error ?? props.supportingText;
    return (
        <v.root.View
            {...slot.props("root")}
            style={slot.style("root", s.root)}
            testID={id("root")}
        >
            <v.container.View
                {...slot.props("container")}
                style={slot.style("container", s.container)}
                testID={id("container")}
            >
                {icon("leadingIcon", props.leadingIcon)}
                {values.map((value, index) => (
                    <Chip
                        // Duplicates may repeat a value, so its place keys it too.
                        key={`${index}:${value}`}
                        props={props}
                        value={value}
                        onRemove={() => remove(index)}
                    />
                ))}
                <v.input.TextInput
                    {...slot.props("input")}
                    value={text}
                    onChangeText={slot.on(
                        "input",
                        "onChangeText",
                        onChangeText,
                    )}
                    onSubmitEditing={slot.on("input", "onSubmitEditing", () => {
                        ensureFocused();
                        service.send({ type: "INPUT.ENTER" });
                        service.send({ type: "INPUT.CLEAR" });
                    })}
                    submitBehavior="submit"
                    blurOnSubmit={false}
                    onKeyPress={slot.on(
                        "input",
                        "onKeyPress",
                        (event: TextInputKeyPressEvent) => {
                            if (
                                event.nativeEvent.key === "Backspace" &&
                                text === "" &&
                                values.length > 0
                            )
                                remove(values.length - 1);
                        },
                    )}
                    onFocus={slot.on("input", "onFocus", () =>
                        service.send({ type: "INPUT.FOCUS" }),
                    )}
                    onBlur={slot.on("input", "onBlur", () =>
                        service.send({ type: "ROOT.BLUR" }),
                    )}
                    editable={editable}
                    placeholder={props.placeholder ?? " "}
                    maxLength={props.maxLength}
                    {...(typeof props.label === "string"
                        ? { "aria-label": props.label }
                        : {})}
                    aria-invalid={invalid}
                    style={slot.style("input", s.input)}
                    testID={id("input")}
                />
                <v.label.Text
                    {...slot.props("label")}
                    selectable={false}
                    pointerEvents="none"
                    style={slot.style("label", s.label)}
                    testID={id("label")}
                >
                    {props.label}
                </v.label.Text>
                {icon("trailingIcon", props.trailingIcon)}
            </v.container.View>
            {isPresent(supporting) ? (
                <v.supportingText.Text
                    {...slot.props("supportingText")}
                    style={slot.style("supportingText", s.supportingText)}
                    testID={id("supportingText")}
                >
                    {supporting}
                </v.supportingText.Text>
            ) : null}
        </v.root.View>
    );
}

/** Material's input chips in a text field: `<TagsInput label="Tags" defaultValue={["red"]} />`.
 *  Submitting or typing the delimiter adds a chip; Backspace on an empty input removes the last. */
export const TagsInput = withEngine(TagsInputImpl, "TagsInput");
