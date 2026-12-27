// The rating: Root on Zag's rating group machine, its Label and Control (the radio group), an
// Item per star holding the empty Icon and, over it, the Fill or HalfFill the value reaches, and
// the ready-made Rating over them. The arrow keys, Home and End move the value, Space sets it, and
// with `allowHalf` the pointer's side of a star picks the half.

import { ratingAnatomy } from "@pureform/anatomy";
import type { PartName } from "@pureform/anatomy";
import {
    RATING_ROOT_PROPS,
    ratingSelection,
    starFill,
} from "@pureform/binding-core";
import type {
    RatingContentProps,
    RatingInstances,
    RatingRootOwnProps,
    RatingStarInstance,
} from "@pureform/binding-core";
import {
    connectRatingGroupWeb,
    ratingMachineProps,
} from "@pureform/binding-web";
import type { RatingGroupWebApi } from "@pureform/binding-web";
import { normalizeReactProps, useMachine } from "@pureform/fsm-react-web";
import * as ratingGroup from "@pureform/machines/rating-group";
import { type ElementType, type ReactNode, useId, useState } from "react";

import { useControllable } from "../controllable";
import { useFieldsetDisabled, useFormReset } from "../form";
import { StarIcon } from "../glyphs";
import { useIcon } from "../icons";
import { createPartContext } from "../part-context";
import { useComponent, useSlotProps } from "../parts";
import type { ComponentScope, SlotKeyedProps, SlotPropsOf } from "../parts";
import { omitProps } from "../props";
import type { PartProps } from "../props";
import { useDirection } from "../provider";

type Anatomy = typeof ratingAnatomy;

/** What Root shares with its parts. */
interface RatingContextValue {
    readonly scope: ComponentScope<Anatomy>;
    readonly api: RatingGroupWebApi;
}

const context = createPartContext<RatingContextValue>("Rating");

/** Root's props: the variants and tokens, the machine's props (`value`, `count`, `allowHalf`,
 *  `readOnly`, …), `testId` and `unstyled` for every part, `as`, and the element's own props. */
export interface RatingRootProps
    extends Omit<PartProps, keyof RatingRootOwnProps>, RatingRootOwnProps {
    /** Another element or component to render instead of `<div>`. */
    readonly as?: ElementType | undefined;
}

/** A part's props: the element's own, and the part's `unstyled`. */
export interface RatingPartProps extends PartProps {
    readonly unstyled?: boolean | undefined;
}

/** An item's props: a part's, and the star's 1-based `index`. */
export interface RatingItemProps extends RatingPartProps {
    readonly index: number;
}

const noop = () => {};

/** The rating's root, a `<div>` around the label and the control, with the hidden input the value
 *  submits with. */
function Root(props: RatingRootProps): ReactNode {
    const id = useId();
    const dir = useDirection();
    const value = useControllable<"value", number>("Rating", "value", props);
    const [input, setInput] = useState<HTMLInputElement | null>(null);
    const fieldsetDisabled = useFieldsetDisabled(input);
    const service = useMachine(ratingGroup.machine, {
        id: props.id ?? id,
        dir,
        ...ratingMachineProps(props),
        disabled: Boolean(props.disabled || fieldsetDisabled),
        ...value.machineProps,
        defaultValue: value.machineProps.defaultValue ?? 0,
    });
    const api = connectRatingGroupWeb(service, normalizeReactProps);
    useFormReset(input, {
        resetsTo: value.resetsTo ?? 0,
        onBeforeReset: value.beforeReset,
        onReset: () =>
            value.reset(() =>
                service.send({
                    type: "VALUE.SET",
                    value: value.defaultValue ?? 0,
                }),
            ),
    });
    const scope = useComponent(ratingAnatomy, {
        selection: ratingSelection(props),
        testId: props.testId,
        unstyled: props.unstyled,
    });
    const { as, children, ...rest } = omitProps(props, RATING_ROOT_PROPS);
    return (
        <context.Provider value={{ scope, api }}>
            {scope.render("root", {
                element: "div",
                as,
                machine: api.getRootProps(),
                props: {
                    ...rest,
                    children: (
                        <>
                            {children}
                            {/* Its value follows the rating: Zag's sets it once. */}
                            <input
                                {...api.getHiddenInputProps()}
                                ref={setInput}
                                name={props.name}
                                defaultValue={undefined}
                                value={api.value}
                                onChange={noop}
                            />
                        </>
                    ),
                },
            })}
        </context.Provider>
    );
}

/** The label, a `<label>` that names the group and moves focus to a star. */
function Label({ unstyled, ...props }: RatingPartProps): ReactNode {
    const { scope, api } = context.use("Label");
    return scope.render("label", {
        element: "label",
        machine: api.getLabelProps(),
        unstyled,
        props,
    });
}

/** The row of stars, a `radiogroup`. */
function Control({ unstyled, ...props }: RatingPartProps): ReactNode {
    const { scope, api } = context.use("Control");
    return scope.render("control", {
        element: "div",
        machine: api.getControlProps(),
        unstyled,
        props,
    });
}

/** One star, a `radio`. Holds an Icon, and a Fill or HalfFill once the value reaches it. */
function Item({ unstyled, index, ...props }: RatingItemProps): ReactNode {
    const { scope, api } = context.use("Item");
    return scope.render("item", {
        element: "span",
        machine: api.getItemProps({ index }),
        unstyled,
        props,
    });
}

/** The empty star, in the item. */
function Icon({ unstyled, ...props }: RatingPartProps): ReactNode {
    const { scope } = context.use("Icon");
    return scope.render("icon", {
        element: "span",
        machine: { "aria-hidden": "true" },
        unstyled,
        props,
    });
}

/** The filled star over the empty one. Render it for a star the value reaches
 *  (the ready-made one reads Zag's item state). */
function Fill({ unstyled, ...props }: RatingPartProps): ReactNode {
    const { scope } = context.use("Fill");
    return scope.render("fill", {
        element: "span",
        machine: { "aria-hidden": "true" },
        unstyled,
        props,
    });
}

/** The filled star's inline-start half, for a half value. */
function HalfFill({ unstyled, ...props }: RatingPartProps): ReactNode {
    const { scope } = context.use("HalfFill");
    return scope.render("halfFill", {
        element: "span",
        machine: { "aria-hidden": "true" },
        unstyled,
        props,
    });
}

/** The ready-made rating's props: Root's, with `className`, `style`, `slotProps` and `unstyled`
 *  keyed by part (a star's parts also by star, `RatingStarInstance`), a `label` and the star
 *  `icon`. */
export type RatingProps = Omit<
    RatingRootProps,
    keyof SlotKeyedProps<Anatomy> | "children"
> &
    SlotKeyedProps<Anatomy, never, RatingInstances> &
    RatingContentProps<ReactNode>;

function RatingStarIcon({
    filled,
}: {
    readonly filled?: boolean | undefined;
}): ReactNode {
    return useIcon("rating", "star", { filled, fallback: <StarIcon /> });
}

/** Each star of the ready-made rating, filled by the machine's item state. */
function Stars(props: {
    readonly icon: ReactNode;
    readonly slot: SlotPropsOf<PartName<Anatomy>, RatingInstances>;
}): ReactNode {
    const { api } = context.use("Rating");
    const { slot } = props;
    const each =
        slot.each("item") ||
        slot.each("icon") ||
        slot.each("fill") ||
        slot.each("halfFill");
    return api.items.map((index) => {
        const fill = starFill(api.getItemState({ index }));
        const star: RatingStarInstance | undefined = each
            ? { index, fill }
            : undefined;
        return (
            <Item key={index} index={index} {...slot("item", star)}>
                <Icon {...slot("icon", star)}>
                    {props.icon ?? <RatingStarIcon />}
                </Icon>
                {fill === "full" ? (
                    <Fill {...slot("fill", star)}>
                        {props.icon ?? <RatingStarIcon filled />}
                    </Fill>
                ) : null}
                {fill === "half" ? (
                    <HalfFill {...slot("halfFill", star)}>
                        {props.icon ?? <RatingStarIcon filled />}
                    </HalfFill>
                ) : null}
            </Item>
        );
    });
}

/** The ready-made rating: Root, an optional label, and the control with a star per count. */
function ReadyMade(props: RatingProps): ReactNode {
    const slot = useSlotProps<Anatomy, never, RatingInstances>(props);
    const {
        className: _className,
        style: _style,
        slotProps: _slotProps,
        label,
        icon,
        ...rootProps
    } = props;
    return (
        <Root
            {...rootProps}
            {...(slot("root") as Omit<PartProps, "defaultValue">)}
        >
            {label !== undefined ? (
                <Label {...slot("label")}>{label}</Label>
            ) : null}
            <Control {...slot("control")}>
                <Stars icon={icon} slot={slot} />
            </Control>
        </Root>
    );
}

/** A star rating, input or read-only. Use it ready-made,
 *  `<Rating label="Quality" allowHalf defaultValue={3.5} />`, or compose its parts under
 *  `Rating.Root`: `Label` and `Control` holding an `Item` per star, each with `Icon` and, once the
 *  value reaches it, `Fill` (or `HalfFill` for half). */
export const Rating = Object.assign(ReadyMade, {
    Root,
    Label,
    Control,
    Item,
    Icon,
    Fill,
    HalfFill,
});
