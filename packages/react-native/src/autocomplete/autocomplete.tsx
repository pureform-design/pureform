// The autocomplete: the select's field with an editable input, whose trailing arrow turns while
// its list is open. Typing opens the list of the suggestions its text matches, under the field,
// over the page through the portal host (not a `Modal`, which would take the keyboard's focus
// from the input); pressing the arrow opens or closes it. Choosing one sets the value and the
// text to its label and closes it, as do a press outside, the back button, and Escape. As WAI-ARIA
// APG's list autocomplete, the input is a combobox controlling a listbox of the suggestions as
// options; focus stays in the input, and on a keyboard the down and up arrows open the list and
// highlight the next or previous option (the input's `aria-activedescendant`, the option saying
// `aria-selected`), Enter chooses the highlighted one, Alt with the down arrow opens the list and
// with the up arrow closes it.

import { autocompleteAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import {
    autocompleteMatches,
    autocompleteMenuSelection,
    autocompleteSelection,
    flattenEntries,
    isEntryGroup,
    isEntrySeparator,
    isPresent,
} from "@pureform/binding-core";
import type {
    AutocompleteEntry,
    AutocompleteFilter,
    AutocompleteItem,
    AutocompletePart,
    AutocompleteVariantProps,
    ChangeDetails,
    IndicationProps,
    MenuEntry,
    TextFieldAffixProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as combobox from "@pureform/machines/combobox";
import { useId, useMemo, useRef, useState } from "react";
import type { ComponentRef, ReactNode } from "react";
import { Platform, Pressable, View } from "react-native";

import { useIcon } from "../icons";
import { MenuListbox } from "../menu/menu";
import type { MenuProps } from "../menu/menu";
import { Anchored, useFieldPopup } from "../overlay";
import { useStableCallback } from "../parts";
import { Portal } from "../portal";
import { useEngine } from "../provider";
import type { InnerPropsOf } from "../slot-props";
import { Field, partId } from "../text-input";
import type { FieldProps } from "../text-input";

export interface AutocompleteProps
    extends
        Omit<
            AutocompleteVariantProps,
            "leadingIcon" | "prefixText" | "suffixText"
        >,
        TextFieldAffixProps<ReactNode>,
        IndicationProps,
        Omit<FieldProps, "value" | "defaultValue" | "onValueChange"> {
    /** The menu's `style`, `slotProps`, `tokens` and `testId`. */
    readonly menuProps?: InnerPropsOf<MenuProps> | undefined;
    readonly items: readonly AutocompleteEntry<ReactNode>[];
    /** Rendered when no suggestions match. */
    readonly empty?: ReactNode;
    /** The chosen suggestion's value, `null` for none. Controlled when defined. */
    readonly value?: string | null | undefined;
    readonly defaultValue?: string | null | undefined;
    readonly onValueChange?:
        | ((details: ChangeDetails<"value", string | null>) => void)
        | undefined;
    /** The typed text. Controlled when defined. */
    readonly inputValue?: string | undefined;
    readonly defaultInputValue?: string | undefined;
    readonly onInputValueChange?:
        | ((details: ChangeDetails<"inputValue", string>) => void)
        | undefined;
    /** Whether the list is open. Controlled when defined. */
    readonly open?: boolean | undefined;
    readonly defaultOpen?: boolean | undefined;
    readonly onOpenChange?:
        | ((details: ChangeDetails<"open", boolean>) => void)
        | undefined;
    /** Which suggestions the typed text keeps. `false` keeps all (the app filters `items`).
     *  @default labels containing the text, ignoring case */
    readonly filter?: AutocompleteFilter<ReactNode> | false | undefined;
    /** An error message: marks the field invalid and replaces the supporting text. */
    readonly error?: string | undefined;
    /** The arrow's name, for assistive technology. @default "Show suggestions" */
    readonly toggleLabel?: string | undefined;
    readonly testId?: TestIdOverride<AutocompletePart> | undefined;
}

// The list grows from the field's side, as the web's grows from its positioner's origin.
const MENU_ORIGIN = { transformOrigin: "top left" } as const;
const POSITIONING = { sameWidth: true } as const;

function AutocompleteIndicatorIcon(): ReactNode {
    return useIcon("autocomplete", "indicator", {
        semantic: "dropDown",
        fallback: "▾",
    });
}

/** Material's editable exposed dropdown:
 *  `<Autocomplete label="City" items={cities} onValueChange={…} />`. */
export function Autocomplete(props: AutocompleteProps): ReactNode {
    const {
        items,
        empty,
        value: _value,
        defaultValue: _defaultValue,
        onValueChange,
        inputValue: _inputValue,
        defaultInputValue,
        onInputValueChange,
        open: _open,
        defaultOpen,
        onOpenChange,
        filter,
        error,
        toggleLabel,
        testId,
        indication,
        variant: _variant,
        focusColor: _focusColor,
        density: _density,
        tokens: _tokens,
        menuProps,
        ...field
    } = props;
    const engine = useEngine();
    // The list filters by what the user typed only, as the web's does: the text starting as the
    // chosen suggestion's label, or set to one, shows every suggestion.
    const [typed, setTyped] = useState("");
    const allItems = useMemo(() => flattenEntries(items), [items]);
    const matchedEntries = useMemo(
        () => autocompleteMatches(items, typed, filter),
        [items, typed, filter],
    );
    const matches = useMemo(
        () => flattenEntries(matchedEntries),
        [matchedEntries],
    );
    const toMenuItem = (
        entry: AutocompleteItem<ReactNode>,
        groupDisabled?: boolean,
    ) => ({
        value: entry.value,
        label: entry.label,
        disabled: entry.disabled || groupDisabled,
        supportingText: entry.supportingText,
        trailingText: entry.trailingText,
        leadingIcon: entry.leading,
        trailingIcon: entry.trailing,
    });
    const menuEntries: readonly MenuEntry<ReactNode>[] = matchedEntries.map(
        (entry) => {
            if (isEntrySeparator(entry)) return entry;
            if (isEntryGroup(entry)) {
                return {
                    kind: "group" as const,
                    id: entry.id,
                    label: entry.label,
                    disabled: entry.disabled,
                    items: entry.items.map((item) =>
                        toMenuItem(item, entry.disabled),
                    ),
                };
            }
            return toMenuItem(entry);
        },
    );
    const collection = useMemo(
        () =>
            combobox.collection<AutocompleteItem<ReactNode>>({
                items: matches,
                itemToValue: (item) => item.value,
                itemToString: (item) => item.label,
                isItemDisabled: (item) => Boolean(item.disabled),
            }),
        [matches],
    );
    const disabled = props.disabled || props.readOnly;
    // The list the combobox controls, while it shows.
    const listId = useId();
    const initialInputValue =
        defaultInputValue ??
        allItems.find((item) => item.value === props.defaultValue)?.label ??
        "";
    const service = useMachine(combobox.machine, {
        id: listId,
        collection,
        value:
            props.value === undefined
                ? undefined
                : props.value === null
                  ? []
                  : [props.value],
        defaultValue: props.defaultValue != null ? [props.defaultValue] : [],
        onValueChange: (details) =>
            onValueChange?.({ value: details.value[0] ?? null }),
        inputValue: props.inputValue,
        defaultInputValue: initialInputValue,
        onInputValueChange: (details) =>
            onInputValueChange?.({ inputValue: details.inputValue }),
        open: props.open,
        defaultOpen: defaultOpen ?? false,
        onOpenChange: (details) => onOpenChange?.({ open: details.open }),
        allowCustomValue: true,
        selectionBehavior: "replace",
        closeOnSelect: true,
        openOnChange: false,
        disabled: Boolean(props.disabled),
        readOnly: Boolean(props.readOnly),
        onSelect: () => {
            setTyped("");
        },
    });
    const api = combobox.createApi(service);
    const ensureStarted = () => {
        if (service.getStatus() === "NotStarted") {
            service.start();
        }
    };
    const value = api.value[0] ?? null;
    const text = api.inputValue;
    const open = api.open;
    const setOpen = useStableCallback((next: boolean) => {
        ensureStarted();
        api.setOpen(next);
    });
    const { presence, container, anchor, onPlaced, show, close, trigger } =
        useFieldPopup(open, setOpen);
    const listShown = open && presence.present && anchor !== undefined;
    // The option the keys highlight, while the list shows.
    const highlighted = api.highlightedValue ?? undefined;
    const active = listShown
        ? matches.find((item) => item.value === highlighted)?.value
        : undefined;
    const optionId = (optionValue: string) =>
        `${listId}-${matches.findIndex((item) => item.value === optionValue)}`;
    const choose = (chosen: string) => {
        ensureStarted();
        service.send({ type: "ITEM.SELECT", value: chosen });
    };
    const onKeyPress = (event: {
        nativeEvent: { key: string; altKey?: boolean };
        preventDefault?(): void;
    }) => {
        const { key, altKey } = event.nativeEvent;
        if (disabled) return;
        if (key === "ArrowDown" || key === "ArrowUp") {
            event.preventDefault?.();
            if (altKey) {
                if (key === "ArrowDown") show();
                else close();
                return;
            }
            ensureStarted();
            if (!open) {
                show();
                service.send({
                    type: "HIGHLIGHT.SET",
                    value:
                        key === "ArrowDown"
                            ? collection.firstValue
                            : collection.lastValue,
                });
            } else {
                service.send({
                    type:
                        key === "ArrowDown"
                            ? "HIGHLIGHT.NEXT"
                            : "HIGHLIGHT.PREV",
                });
            }
        } else if (key === "Enter" && active !== undefined) {
            event.preventDefault?.();
            choose(active);
        }
    };
    const rootRef = useRef<ComponentRef<typeof View>>(null);
    return (
        <View ref={rootRef}>
            <Field
                {...field}
                {...(error === undefined
                    ? {}
                    : { invalid: true, supportingText: error })}
                name="autocomplete"
                selection={autocompleteSelection({
                    ...props,
                    leadingIcon: isPresent(props.leadingIcon),
                    prefixText: isPresent(props.prefixText),
                    suffixText: isPresent(props.suffixText),
                })}
                testId={(part) => partId(autocompleteAnatomy, part, testId)}
                trailingIcon={
                    props.trailingIcon ?? <AutocompleteIndicatorIcon />
                }
                inputProps={{
                    role: "combobox",
                    // Expanded once the list shows, which then names it.
                    "aria-expanded": listShown,
                    // React Native Web writes these; React Native's types leave them out.
                    ...({ "aria-autocomplete": "list" } as object),
                    ...(listShown ? { "aria-controls": listId } : {}),
                    ...(active === undefined
                        ? {}
                        : { "aria-activedescendant": optionId(active) }),
                    onKeyPress,
                    onBlur: (event) => {
                        if (Platform.OS !== "web" || !open) return;
                        const related = (
                            event as unknown as {
                                readonly relatedTarget?: unknown;
                            }
                        ).relatedTarget;
                        if (!(related instanceof Node)) return;
                        if (
                            rootRef.current instanceof Node &&
                            rootRef.current.contains(related)
                        ) {
                            return;
                        }
                        if (
                            globalThis.document
                                ?.getElementById(listId)
                                ?.contains(related)
                        ) {
                            return;
                        }
                        close();
                    },
                }}
                value={text}
                onValueChange={(details) => {
                    ensureStarted();
                    setTyped(details.value);
                    service.send({
                        type: "INPUT.CHANGE",
                        value: details.value,
                    });
                    show();
                }}
                expanded={open}
                container={container}
            />
            {/* The arrow, over the field's trailing icon (which takes no presses itself). */}
            <Pressable
                role="button"
                aria-label={toggleLabel ?? "Show suggestions"}
                aria-expanded={open}
                disabled={disabled}
                onLayout={trigger.onLayout}
                onPress={() => (open ? close() : show())}
                style={trigger.style}
            />
            {presence.present && anchor ? (
                <Portal layer="menu">
                    <Anchored
                        anchor={anchor}
                        positioning={POSITIONING}
                        placement="bottom-start"
                        gutter={0}
                        onPressOutside={close}
                        exclude={() => rootRef.current}
                        onPlaced={onPlaced}
                    >
                        {() => (
                            <engine.View
                                {...presence.props}
                                style={{
                                    // A closing list takes no more presses.
                                    pointerEvents: open ? "auto" : "none",
                                    ...MENU_ORIGIN,
                                    ...presence.style,
                                }}
                            >
                                {matches.length > 0 ? (
                                    <MenuListbox
                                        {...menuProps}
                                        {...autocompleteMenuSelection({
                                            focusColor: props.focusColor,
                                            density: props.density,
                                        })}
                                        listbox={{
                                            id: listId,
                                            active: {
                                                value: active,
                                                idOf: optionId,
                                            },
                                        }}
                                        {...(typeof props.label === "string"
                                            ? { "aria-label": props.label }
                                            : {})}
                                        items={menuEntries}
                                        grouped={false}
                                        {...(indication === undefined
                                            ? {}
                                            : { indication })}
                                        value={value}
                                        onSelect={(details) =>
                                            choose(details.value)
                                        }
                                    />
                                ) : isPresent(empty) ? (
                                    empty
                                ) : null}
                            </engine.View>
                        )}
                    </Anchored>
                </Portal>
            ) : null}
        </View>
    );
}
