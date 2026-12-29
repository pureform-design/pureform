// The select: a field that takes no typing, whose trailing arrow turns while its list is open.
// Pressing it opens a list of its items below it, over the page in a `Modal`; picking one closes
// it. The list grows in and fades out as on the web, and the `Modal` closes once it's gone. To
// assistive technology it's a select-only combobox (APG) controlling a listbox of options. On the
// web its keys are the web's select's: Enter, Space, and the arrow keys up and down open the list
// on the chosen option; the arrow keys sideways (by direction), Home and End choose without
// opening it; in the list the arrow keys, Home and End move, Enter and Space choose, and Escape
// and Tab close it, focus going back to the field.

import { selectAnatomy } from "@pureform/anatomy";
import type { TestIdOverride } from "@pureform/anatomy";
import {
    flattenEntries,
    fromSelectList,
    isEntryGroup,
    isEntrySeparator,
    isPresent,
    SELECT_COLLECTION,
    selectMenuSelection,
    selectSelection,
    selectSummary,
    toSelectList,
} from "@pureform/binding-core";
import type {
    ChangeDetails,
    IndicationProps,
    MenuEntry,
    SelectEntry,
    SelectItem,
    SelectPart,
    SelectValue,
    SelectValueProps,
    SelectVariantProps,
    TextFieldAffixProps,
} from "@pureform/binding-core";
import { useMachine } from "@pureform/fsm-react-native";
import * as select from "@pureform/machines/select";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { useExclusiveDropdown } from "../exclusive-dropdown";
import { useIcon } from "../icons";
import { isTypedKey, MenuKeys, MenuListbox, typeahead } from "../menu/menu";
import type { MenuProps } from "../menu/menu";
import { useControllable } from "../parts";
import { usePresence } from "../presence";
import { useDirection, useEngine } from "../provider";
import type { InnerPropsOf } from "../slot-props";
import { Field, partId } from "../text-input";
import type { FieldProps } from "../text-input";

// A view, read for where it sits on screen.
interface Measurable {
    measureInWindow: (
        done: (
            left: number,
            top: number,
            width: number,
            height: number,
        ) => void,
    ) => void;
}

interface SelectBaseProps
    extends
        Omit<SelectVariantProps, "leadingIcon" | "prefixText" | "suffixText">,
        TextFieldAffixProps<ReactNode>,
        IndicationProps,
        Omit<
            FieldProps,
            "value" | "defaultValue" | "onValueChange" | "inputProps"
        > {
    /** The menu's `style`, `slotProps`, `tokens` and `testId`. */
    readonly menuProps?: InnerPropsOf<MenuProps> | undefined;
    readonly items: readonly SelectEntry<ReactNode>[];
    /** What the field shows for the chosen options. @default the labels, joined by ", " */
    readonly summary?:
        | ((chosen: readonly SelectItem<ReactNode>[]) => string)
        | undefined;
    /** Rendered when the list has no items. */
    readonly empty?: ReactNode;
    readonly testId?: TestIdOverride<SelectPart> | undefined;
    /** The select's name when it draws no `label`, as the web's `aria-label`. */
    readonly "aria-label"?: string | undefined;
}

/** The select's props. The value is the picked item's, `null` for none, controlled when defined;
 *  with `multiple`, an array of the picked items' values, and picking toggles without closing. */
export type SelectProps = SelectBaseProps & SelectValueProps;

// The menu grows from the field's side, as the web's grows from its positioner's origin.
const MENU_ORIGIN = { transformOrigin: "top left" } as const;

function SelectIndicatorIcon(): ReactNode {
    return useIcon("select", "indicator", {
        semantic: "dropDown",
        fallback: "▾",
    });
}

function SelectCheckIcon(): ReactNode {
    return useIcon("select", "check", { fallback: "✓" });
}

/** Material's select: `<Select label="Size" items={sizes} defaultValue="m" />`. */
export function Select(props: SelectProps): ReactNode {
    const {
        items: entries,
        value: _value,
        defaultValue: _defaultValue,
        onValueChange,
        multiple,
        summary,
        empty,
        testId,
        indication,
        menuProps,
        "aria-label": ariaLabel,
        ...field
    } = props;
    const flatItems = useMemo(() => flattenEntries(entries), [entries]);
    const name =
        ariaLabel ??
        (typeof props.label === "string" ? props.label : undefined);
    const machineId = useId();
    const dir = useDirection();
    const [chosen, setChosen] = useControllable<"value", SelectValue>(
        "Select",
        "value",
        props.value,
        props.defaultValue,
        onValueChange as
            | ((details: ChangeDetails<"value", SelectValue>) => void)
            | undefined,
        multiple ? [] : null,
    );
    const collection = useMemo(
        () =>
            select.collection<SelectItem<ReactNode>>({
                items: flatItems,
                ...SELECT_COLLECTION,
            }),
        [flatItems],
    );
    const service = useMachine(select.machine, {
        id: machineId,
        dir,
        collection,
        multiple: Boolean(multiple),
        disabled: Boolean(props.disabled),
        value: toSelectList(chosen) ?? [],
        onValueChange(details) {
            setChosen(fromSelectList(details.value, multiple));
        },
    }) as select.Service<SelectItem<ReactNode>>;
    const api = select.createApi(service);
    const many = multiple ? api.value : undefined;
    const value = multiple ? null : (api.value[0] ?? null);
    const expanded = api.open;
    const engine = useEngine();
    const [menu, setMenu] = useState<{
        left: number;
        top: number;
        width: number;
    }>();
    useExclusiveDropdown(expanded, () =>
        service.send({ type: "CLOSE", restoreFocus: false }),
    );
    const presence = usePresence(expanded, "popup");
    const container = useRef<Measurable>(null);
    const open = () =>
        container.current?.measureInWindow((left, top, width, height) => {
            setMenu({ left, top: top + height, width });
            service.send({ type: "OPEN" });
        });
    const combobox = useRef<{ focus?(): void }>(null);
    // On the web, focus goes back to the field once the list is gone.
    const refocus = useRef(false);
    const close = () => {
        service.send({ type: "CLOSE", restoreFocus: false });
        refocus.current = Platform.OS === "web";
    };
    // Typed on the field: the list opens on the first option starting with it (WAI-ARIA APG's
    // select-only combobox).
    const [search, setSearch] = useState<string>();
    const typed = useRef(typeahead());
    const onFieldKey = (event: {
        nativeEvent: {
            key: string;
            altKey?: boolean;
            ctrlKey?: boolean;
            metaKey?: boolean;
        };
        preventDefault(): void;
    }) => {
        if (props.disabled || expanded) return;
        const { key } = event.nativeEvent;
        if (isTypedKey(event.nativeEvent)) {
            event.preventDefault();
            setSearch(typed.current(key));
            open();
            return;
        }
        if (key === " " || key === "ArrowDown" || key === "ArrowUp") {
            setSearch(undefined);
            open();
        } else if (key === "ArrowRight") {
            service.send({ type: "TRIGGER.FOCUS" });
            service.send({ type: "TRIGGER.ARROW_RIGHT" });
        } else if (key === "ArrowLeft") {
            service.send({ type: "TRIGGER.FOCUS" });
            service.send({ type: "TRIGGER.ARROW_LEFT" });
        } else if (key === "Home") {
            service.send({ type: "TRIGGER.FOCUS" });
            service.send({ type: "TRIGGER.HOME" });
        } else if (key === "End") {
            service.send({ type: "TRIGGER.FOCUS" });
            service.send({ type: "TRIGGER.END" });
        } else return;
        event.preventDefault();
    };
    useEffect(() => {
        if (presence.present || !refocus.current) return undefined;
        refocus.current = false;
        // After the `Modal` lets go: its focus trap holds focus while it's mounted, and may hand
        // it back to the page a frame later, so it's checked again then.
        let frame = requestAnimationFrame(() => {
            combobox.current?.focus?.();
            frame = requestAnimationFrame(() => {
                const field = combobox.current as unknown;
                if (globalThis.document?.activeElement !== field)
                    combobox.current?.focus?.();
            });
        });
        return () => cancelAnimationFrame(frame);
    }, [presence.present]);
    const shown = summary
        ? selectSummary(api.selectedItems, summary)
        : api.valueAsString;
    const toMenuItem = (
        entry: SelectItem<ReactNode>,
        groupDisabled?: boolean,
    ) => {
        const check = multiple ? (
            <View
                style={{
                    opacity: many?.includes(entry.value) ? 1 : 0,
                }}
            >
                <SelectCheckIcon />
            </View>
        ) : null;
        const leadingIcon =
            check && isPresent(entry.leading) ? (
                <View
                    style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                    }}
                >
                    {check}
                    {entry.leading}
                </View>
            ) : (
                (check ??
                (isPresent(entry.leading) ? entry.leading : undefined))
            );
        return {
            value: entry.value,
            label: entry.label,
            disabled: entry.disabled || groupDisabled,
            supportingText: entry.supportingText,
            trailingText: entry.trailingText,
            trailingIcon: entry.trailing,
            leadingIcon,
        };
    };
    const menuEntries: readonly MenuEntry<ReactNode>[] = entries.map(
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
    // The list the combobox controls, while it shows.
    const listId = useId();
    // React Native Web draws the `Modal` as a `role="dialog"`, which needs a name.
    const windowName =
        Platform.OS === "web" && name !== undefined
            ? ({ "aria-label": name } as object)
            : {};
    return (
        <View>
            <Field
                {...field}
                name="select"
                aria-label={name}
                selection={selectSelection({
                    ...props,
                    leadingIcon: isPresent(props.leadingIcon),
                    prefixText: isPresent(props.prefixText),
                    suffixText: isPresent(props.suffixText),
                })}
                testId={(part) => partId(selectAnatomy, part, testId)}
                trailingIcon={props.trailingIcon ?? <SelectIndicatorIcon />}
                value={shown}
                display
                expanded={expanded}
                container={container}
            />
            <Pressable
                ref={combobox as never}
                // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props -- aria-controls is spread in below while the menu is shown
                role="combobox"
                {...(name !== undefined ? { "aria-label": name } : {})}
                aria-expanded={expanded}
                {...(expanded && presence.present && menu
                    ? { "aria-controls": listId }
                    : {})}
                disabled={props.disabled}
                onPress={() => {
                    setSearch(undefined);
                    open();
                }}
                {...(Platform.OS === "web"
                    ? ({ onKeyDown: onFieldKey } as object)
                    : {})}
                style={StyleSheet.absoluteFill}
            />
            <Modal
                transparent
                visible={presence.present && menu !== undefined}
                onRequestClose={close}
                {...windowName}
            >
                <Pressable
                    accessible={false}
                    focusable={false}
                    style={StyleSheet.absoluteFill}
                    onPress={close}
                />
                {presence.present && menu ? (
                    <engine.View
                        {...presence.props}
                        style={{
                            position: "absolute",
                            ...menu,
                            // A closing menu takes no more presses.
                            pointerEvents: expanded ? "auto" : "none",
                            ...MENU_ORIGIN,
                            ...presence.style,
                        }}
                    >
                        <MenuKeys
                            // oxlint-disable-next-line jsx-a11y/no-autofocus -- an opened menu takes focus, as the menu pattern asks
                            autoFocus
                            search={search}
                            onKey={(key) => {
                                if (key === "Tab") close();
                                return false;
                            }}
                        >
                            {flatItems.length === 0 && isPresent(empty) ? (
                                empty
                            ) : (
                                <MenuListbox
                                    {...menuProps}
                                    listbox={{
                                        id: listId,
                                        multiple: !!multiple,
                                    }}
                                    {...(name !== undefined
                                        ? { "aria-label": name }
                                        : {})}
                                    {...selectMenuSelection({
                                        focusColor: props.focusColor,
                                        density: props.density,
                                    })}
                                    items={menuEntries}
                                    grouped={false}
                                    {...(indication === undefined
                                        ? {}
                                        : { indication })}
                                    {...(multiple
                                        ? { values: many ?? [] }
                                        : { value })}
                                    onSelect={(details) => {
                                        service.send({
                                            type: "ITEM.CLICK",
                                            value: details.value,
                                        });
                                        if (!multiple) {
                                            refocus.current =
                                                Platform.OS === "web";
                                        }
                                    }}
                                />
                            )}
                        </MenuKeys>
                    </engine.View>
                ) : null}
            </Modal>
        </View>
    );
}
