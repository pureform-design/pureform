// The button group: Root, a row (`buttonGroupAnatomy`) on `@pureform/machines/button-group` when
// selectable; its Button and IconButton, the button and icon button in the group's variants and
// selection; and the ready-made ButtonGroup over them, which places each button by its index.

import { buttonGroupAnatomy } from "@pureform/anatomy";
import type { buttonAnatomy, iconButtonAnatomy } from "@pureform/anatomy";
import {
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
import { normalizeReactProps, useMachine } from "@pureform/fsm-react-web";
import * as buttonGroup from "@pureform/machines/button-group";
import { type ElementType, type ReactNode, useId } from "react";

import { Button } from "../button/button";
import type { ButtonProps } from "../button/button";
import { useControllable } from "../controllable";
import { IconButton } from "../icon-button/icon-button";
import type { IconButtonProps } from "../icon-button/icon-button";
import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { InnerPropsOf, SlotKeyedProps } from "../parts";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

/** What Root shares with its buttons. */
interface ButtonGroupContextValue {
    readonly api: ButtonGroupWebApi;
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
    readonly as?: ElementType | undefined;
}

/** What a grouped button takes besides a button's props: its value in a selectable group, and
 *  its place in the group (`single` unless given; in a connected group give `first`, `middle` or
 *  `last`, or use `buttonGroupPosition`). */
interface GroupedProps {
    readonly value?: string | undefined;
    readonly position?: ButtonGroupPosition | undefined;
}

export type ButtonGroupButtonProps = Omit<ButtonProps, "position" | "value"> &
    GroupedProps;
export type ButtonGroupIconButtonProps = Omit<
    IconButtonProps,
    "position" | "value"
> &
    GroupedProps;

/** The group's root, a `<div role="group">` that runs the toggle group when selectable. */
function Root(props: ButtonGroupRootProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const value = useControllable<"value", string[]>(
        "ButtonGroup",
        "value",
        props,
    );
    const service = useMachine(buttonGroup.machine, {
        id: props.id ?? id,
        dir,
        ...buttonGroupMachineProps(props),
        ...value.machineProps,
    });
    const api = connectButtonGroupWeb(service, normalizeReactProps);
    const scope = useComponent(buttonGroupAnatomy, {
        selection: buttonGroupSelection(props),
        testId: props.testId,
        unstyled: props.unstyled,
    });
    const { as, ...rest } = omitProps(props, BUTTON_GROUP_ROOT_PROPS);
    return (
        <context.Provider value={{ api, props }}>
            {scope.render("root", {
                element: "div",
                as,
                machine: props.selectable
                    ? buttonGroupRootProps(api.getRootProps())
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
    { value, ...props }: P,
    fill: (variant: ButtonProps["variant"]) => unknown,
): object => {
    const { api, props: group } = context.use(name);
    const variants = groupedButtonVariants(group, props as never, "single");
    const own = {
        ...props,
        ...variants,
        variant: fill(variants.variant),
        disabled: props.disabled || group.disabled,
        indication:
            (props as { indication?: unknown }).indication ?? group.indication,
    };
    if (!group.selectable || value === undefined) return own;
    const item = { value, disabled: props.disabled };
    return {
        ...own,
        ...toggleGroupItemProps(api, item),
        toggle: true,
    };
};

/** A button in the group, in its variants and, given a `value`, its selection. */
function GroupButton(props: ButtonGroupButtonProps): ReactNode {
    const grouped = useGrouped("Button", props, (variant) => variant);
    return <Button {...(grouped as ButtonProps)} />;
}

/** An icon button in the group, in its variants and, given a `value`, its selection. A
 *  button's `text` fill is an icon button's `standard`. */
function GroupIconButton(props: ButtonGroupIconButtonProps): ReactNode {
    const grouped = useGrouped("IconButton", props, (variant) =>
        variant === "text" ? "standard" : variant,
    );
    return <IconButton {...(grouped as IconButtonProps)} />;
}

type Keyed = SlotKeyedProps<typeof buttonGroupAnatomy>;

/** The ready-made group's props: Root's, with `className`, `style` and `slotProps` keyed by the
 *  group's own part (`root`), the buttons as data, and the defaults of the buttons it draws:
 *  `buttonProps` for those with a label, `iconButtonProps` for icon-only ones. */
export interface ButtonGroupProps
    extends
        Omit<ButtonGroupRootProps, keyof Keyed | "children">,
        Keyed,
        Omit<ButtonGroupContentProps<ReactNode>, "items"> {
    /** The buttons, in order: each its data and its own `className`, `style`, `slotProps`,
     *  `unstyled` and `tokens`, over the defaults for its kind. */
    readonly items?: readonly ButtonGroupEntry[] | undefined;
    /** Every labelled button's `className`, `style`, `slotProps`, `unstyled`, `testId` and
     *  `tokens`, keyed by the button's parts. An item's own `testId` wins. */
    readonly buttonProps?: InnerPropsOf<typeof buttonAnatomy> | undefined;
    /** The same for every icon-only button, keyed by the icon button's parts. */
    readonly iconButtonProps?:
        | InnerPropsOf<typeof iconButtonAnatomy>
        | undefined;
}

/** One button of the ready-made group: its data, and its own customizing props, over the defaults
 *  for its kind (`buttonProps` with a label, `iconButtonProps` without one). */
export type ButtonGroupEntry = ButtonGroupItem<ReactNode> &
    Omit<
        InnerPropsOf<typeof buttonAnatomy> &
            InnerPropsOf<typeof iconButtonAnatomy>,
        "testId"
    >;

/** The ready-made group: a button per item with a label, an icon button per icon-only item, each
 *  placed by its index. */
function ReadyMade(props: ButtonGroupProps): ReactNode {
    const {
        items = [],
        className: _className,
        style: _style,
        slotProps: _slotProps,
        buttonProps,
        iconButtonProps,
        ...rootProps
    } = props;
    const slot = useSlotProps(props);
    const one = (item: ButtonGroupEntry, index: number) => ({
        value: item.value ?? (props.selectable ? String(index) : undefined),
        position: buttonGroupPosition(index, items.length, props.connected),
        disabled: item.disabled,
        onClick: item.onClick,
        "aria-label": item["aria-label"],
        interactionSource: item.interactionSource,
    });
    const own = (item: ButtonGroupEntry) => ({
        className: item.className,
        style: item.style,
        slotProps: item.slotProps,
        unstyled: item.unstyled,
        tokens: item.tokens,
    });
    return (
        <Root {...rootProps} {...(slot("root") as object)}>
            {items.map((item, index) =>
                item.label === undefined ? (
                    <GroupIconButton
                        key={item.value ?? index}
                        {...(overDefaults(
                            iconButtonProps,
                            own(item) as InnerPropsOf<typeof iconButtonAnatomy>,
                        ) as object)}
                        {...(one(item, index) as object)}
                        testId={item.testId ?? iconButtonProps?.testId}
                        icon={item.icon}
                        width={item.width}
                    />
                ) : (
                    <GroupButton
                        key={item.value ?? index}
                        {...(overDefaults(
                            buttonProps,
                            own(item) as InnerPropsOf<typeof buttonAnatomy>,
                        ) as object)}
                        {...(one(item, index) as object)}
                        testId={item.testId ?? buttonProps?.testId}
                        label={item.label}
                        icon={item.icon}
                    />
                ),
            )}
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
