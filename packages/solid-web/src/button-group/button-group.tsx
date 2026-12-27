// The button group: Root, a row (`buttonGroupAnatomy`) on `@pureform/machines/button-group` when
// selectable; its Button and IconButton, the button and icon button in the group's variants and
// selection; and the ready-made ButtonGroup over them, which places each button by its index.

import { buttonGroupAnatomy } from "@pureform/anatomy";
import type { buttonAnatomy, iconButtonAnatomy } from "@pureform/anatomy";
import {
    BUTTON_GROUP_CONTENT_PROPS,
    BUTTON_GROUP_ROOT_PROPS,
    buttonGroupPosition,
    buttonGroupSelection,
    groupedButtonVariants,
} from "@pureform/binding-core";
import type {
    ButtonGroupContentProps,
    ButtonGroupItem,
    ButtonGroupPosition,
    ButtonGroupRootOwnProps,
} from "@pureform/binding-core";
import {
    buttonGroupMachineProps,
    buttonGroupRootProps,
    connectButtonGroupWeb,
    overDefaults,
    toggleGroupItemProps,
} from "@pureform/binding-web";
import type { ButtonGroupWebApi } from "@pureform/binding-web";
import { normalizeSolidProps, useMachine } from "@pureform/fsm-solid-web";
import * as buttonGroup from "@pureform/machines/button-group";
import type { JSX, ValidComponent } from "@solidjs/web";
import {
    type Accessor,
    createMemo,
    createUniqueId,
    For,
    merge,
    omit,
    Show,
} from "solid-js";

import { Button } from "../button/button";
import type { ButtonProps } from "../button/button";
import { useControllable } from "../controllable";
import { IconButton } from "../icon-button/icon-button";
import type { IconButtonProps } from "../icon-button/icon-button";
import { createPartContext } from "../part-context";
import { createSlotProps, useComponent } from "../parts";
import type { InnerPropsOf, SlotKeyedProps } from "../parts";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

/** What Root shares with its buttons. */
interface ButtonGroupContextValue {
    readonly api: Accessor<ButtonGroupWebApi>;
    readonly props: ButtonGroupRootProps;
}

const context = createPartContext<ButtonGroupContextValue>("ButtonGroup");

/** Root's props: the group's `size` and `connected`, the buttons' variants, the selection
 *  (`selectable`, `value`, …), `testId`, `as`, and the element's own props. Name the group with
 *  `aria-label` or `aria-labelledby`. */
export interface ButtonGroupRootProps
    extends
        Omit<PartProps, keyof ButtonGroupRootOwnProps>,
        ButtonGroupRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ValidComponent | undefined;
}

/** What a grouped button takes besides a button's props: its value in a selectable group, and
 *  its place in the group (`single` unless given; in a connected group give `first`, `middle` or
 *  `last`, or use `buttonGroupPosition`). */
interface GroupedProps {
    readonly value?: string | undefined;
    readonly position?: ButtonGroupPosition | undefined;
}

export type ButtonGroupButtonProps = Omit<ButtonProps, "position"> &
    GroupedProps;
export type ButtonGroupIconButtonProps = Omit<IconButtonProps, "position"> &
    GroupedProps;

/** The group's root, a `<div role="group">` that runs the toggle group when selectable. */
function Root(props: ButtonGroupRootProps): JSX.Element {
    const id = createUniqueId();
    const dir = useDirection();
    const value = useControllable("ButtonGroup", "value", props);
    const service = useMachine(buttonGroup.machine, () => ({
        id: props.id ?? id,
        dir: dir(),
        ...buttonGroupMachineProps(props),
        ...value.machineProps(),
    }));
    const api = createMemo(() =>
        connectButtonGroupWeb(service, normalizeSolidProps),
    );
    const scope = useComponent(buttonGroupAnatomy, {
        selection: () => buttonGroupSelection(props),
        testId: () => props.testId,
        unstyled: () => props.unstyled,
    });
    const rest = omit(props, "as", ...BUTTON_GROUP_ROOT_PROPS);
    return (
        <context.Provider value={{ api, props }}>
            {scope.render("root", {
                element: "div",
                as: () => props.as,
                machine: () =>
                    props.selectable
                        ? buttonGroupRootProps(api().getRootProps())
                        : { role: "group" },
                props: rest,
            })}
        </context.Provider>
    );
}

// A grouped button's props over its own: the group's variants and its position, and in a
// selectable group Zag's item props, its id, and its pressed state.
const useGrouped = <
    P extends GroupedProps & { readonly disabled?: boolean | undefined },
>(
    name: string,
    props: P,
    fill: (variant: ButtonProps["variant"]) => unknown,
) => {
    const { api, props: group } = context.use(name);
    const item = () =>
        props.value === undefined
            ? undefined
            : { value: props.value, disabled: props.disabled };
    const selectable = () => !!group.selectable && item() !== undefined;
    const variants = () => {
        const v = groupedButtonVariants(group, props as never, "single");
        return {
            ...v,
            variant: fill(v.variant),
            disabled: props.disabled || group.disabled,
        };
    };
    const selection = () => {
        const one = item();
        if (!selectable() || !one) return {};
        return { ...toggleGroupItemProps(api(), one), toggle: true };
    };
    return merge(
        omit(props, "value"),
        {
            get color() {
                return variants().color;
            },
            get variant() {
                return variants().variant;
            },
            get corner() {
                return variants().corner;
            },
            get density() {
                return variants().density;
            },
            get size() {
                return variants().size;
            },
            get position() {
                return variants().position;
            },
            get disabled() {
                return variants().disabled;
            },
            get indication() {
                return (
                    (props as { indication?: unknown }).indication ??
                    group.indication
                );
            },
        },
        selection,
    );
};

/** A button in the group, in its variants and, given a `value`, its selection. */
function GroupButton(props: ButtonGroupButtonProps): JSX.Element {
    const merged = useGrouped("Button", props, (variant) => variant);
    return <Button {...(merged as unknown as ButtonProps)} />;
}

/** An icon button in the group, in its variants and, given a `value`, its selection. A
 *  button's `text` fill is an icon button's `standard`. */
function GroupIconButton(props: ButtonGroupIconButtonProps): JSX.Element {
    const merged = useGrouped("IconButton", props, (variant) =>
        variant === "text" ? "standard" : variant,
    );
    return <IconButton {...(merged as unknown as IconButtonProps)} />;
}

type Keyed = SlotKeyedProps<typeof buttonGroupAnatomy>;

/** The ready-made group's props: Root's, with `class`, `style` and `slotProps` keyed by the
 *  group's own part (`root`), the buttons as data, and the defaults of the buttons it draws:
 *  `buttonProps` for those with a label, `iconButtonProps` for icon-only ones. */
export interface ButtonGroupProps
    extends
        Omit<ButtonGroupRootProps, keyof Keyed | "children">,
        Keyed,
        Omit<ButtonGroupContentProps<JSX.Element>, "items"> {
    /** The buttons, in order: each its data and its own `class`, `style`, `slotProps`,
     *  `unstyled` and `tokens`, over the defaults for its kind. */
    readonly items?: readonly ButtonGroupEntry[] | undefined;
    /** Every labelled button's `class`, `style`, `slotProps`, `unstyled`, `testId` and
     *  `tokens`, keyed by the button's parts. An item's own `testId` wins. */
    readonly buttonProps?: InnerPropsOf<typeof buttonAnatomy> | undefined;
    /** The same for every icon-only button, keyed by the icon button's parts. */
    readonly iconButtonProps?:
        | InnerPropsOf<typeof iconButtonAnatomy>
        | undefined;
}

/** One button of the ready-made group: its data, and its own customizing props, over the defaults
 *  for its kind (`buttonProps` with a label, `iconButtonProps` without one). */
export type ButtonGroupEntry = ButtonGroupItem<JSX.Element> &
    Omit<
        InnerPropsOf<typeof buttonAnatomy> &
            InnerPropsOf<typeof iconButtonAnatomy>,
        "testId"
    >;

const READY_MADE_PROPS = [
    "class",
    "style",
    "slotProps",
    "buttonProps",
    "iconButtonProps",
    ...BUTTON_GROUP_CONTENT_PROPS,
] as const;

/** The ready-made group: a button per item with a label, an icon button per icon-only item, each
 *  placed by its index. */
function ReadyMade(props: ButtonGroupProps): JSX.Element {
    // An entry per item, keyed by its value (else its index), so a button follows its item's
    // changes rather than being made again.
    const entries = createMemo(() =>
        (props.items ?? []).map((item, index) => ({
            key: item.value ?? index,
            item,
        })),
    );
    const position = (index: number) =>
        buttonGroupPosition(index, entries().length, props.connected);
    const one = (
        item: ButtonGroupEntry,
        index: number,
        defaults: { readonly testId?: unknown } | undefined,
    ) => ({
        testId: item.testId ?? defaults?.testId,
        value: item.value ?? (props.selectable ? String(index) : undefined),
        position: position(index),
        disabled: item.disabled,
        onClick: item.onClick,
        "aria-label": item["aria-label"],
        interactionSource: item.interactionSource,
    });
    const customOf = (item: ButtonGroupEntry) => ({
        class: item.class,
        style: item.style,
        slotProps: item.slotProps,
        unstyled: item.unstyled,
        tokens: item.tokens,
    });
    const root = createSlotProps(props)("root");
    const own = omit(props, ...READY_MADE_PROPS) as ButtonGroupRootProps;
    return (
        <Root {...own} {...(root as object)}>
            <For each={entries()} keyed={(entry) => entry.key}>
                {(entry, index) => (
                    <Show
                        when={entry().item.label !== undefined}
                        fallback={
                            <GroupIconButton
                                {...(overDefaults(
                                    props.iconButtonProps,
                                    customOf(entry().item) as InnerPropsOf<
                                        typeof iconButtonAnatomy
                                    >,
                                ) as object)}
                                {...(one(
                                    entry().item,
                                    index(),
                                    props.iconButtonProps,
                                ) as object)}
                                icon={entry().item.icon}
                                width={entry().item.width}
                            />
                        }
                    >
                        <GroupButton
                            {...(overDefaults(
                                props.buttonProps,
                                customOf(entry().item) as InnerPropsOf<
                                    typeof buttonAnatomy
                                >,
                            ) as object)}
                            {...(one(
                                entry().item,
                                index(),
                                props.buttonProps,
                            ) as object)}
                            label={entry().item.label}
                            icon={entry().item.icon}
                        />
                    </Show>
                )}
            </For>
        </Root>
    );
}

/** M3 Expressive's button group. Use it ready-made, `<ButtonGroup connected selectable="single"
 *  items={[{ label: "Day" }, { label: "Week" }]} />`, or compose it: `ButtonGroup.Root` holding
 *  `ButtonGroup.Button`s and `ButtonGroup.IconButton`s, each with its `position` in a connected
 *  group and its `value` in a selectable one. */
export const ButtonGroup = Object.assign(ReadyMade, {
    Root,
    Button: GroupButton,
    IconButton: GroupIconButton,
});
