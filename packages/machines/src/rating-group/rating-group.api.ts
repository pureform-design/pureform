import type {
    ItemProps,
    ItemState,
    RatingGroupApi,
    RatingGroupService,
} from "./rating-group.types";

const defaultRatingValueText = (index: number): string =>
    index === 1 ? "1 star" : `${index} stars`;

export function createRatingGroupApi(
    service: RatingGroupService,
): RatingGroupApi {
    const { context, computed, prop, send } = service;
    const id = prop("id");
    const customIds = prop("ids");
    const count = prop("count");
    const allowHalf = prop("allowHalf");
    const value = context.get("value");
    const hoveredValue = context.get("hoveredValue");
    const hovering = computed("isHovering");
    const disabled = computed("isDisabled");
    const readOnly = prop("readOnly");
    const interactive = computed("isInteractive");
    const items = Array.from({ length: count }, (_, idx) => idx + 1);

    const getItemState = ({ index }: ItemProps): ItemState => {
        const displayValue = hovering ? hoveredValue : value;
        const equal = Math.ceil(displayValue) === index;
        const highlighted = index <= displayValue || equal;
        const half = equal && Math.abs(displayValue - index) === 0.5;
        const checked =
            value > 0 &&
            (value === index || (allowHalf && value === index - 0.5));
        const hovered =
            hovering &&
            (hoveredValue === index ||
                (allowHalf && hoveredValue === index - 0.5));

        return {
            highlighted,
            half,
            checked,
            hovered,
        };
    };

    return {
        value,
        hoveredValue,
        count,
        items,
        allowHalf,
        hovering,
        disabled,
        invalid: prop("invalid"),
        readOnly,
        required: prop("required"),
        interactive,
        dir: prop("dir"),
        name: prop("name"),
        form: prop("form"),
        translations: {
            ratingValueText:
                prop("translations")?.ratingValueText ?? defaultRatingValueText,
        },
        ids: {
            root: customIds.root ?? `rating:${id}`,
            label: customIds.label ?? `rating:${id}:label`,
            control: customIds.control ?? `rating:${id}:control`,
            hiddenInput: customIds.hiddenInput ?? `rating:${id}:input`,
            item: (itemId: string) =>
                customIds.item?.(itemId) ?? `rating:${id}:item:${itemId}`,
        },
        setValue(nextValue) {
            send({ type: "VALUE.SET", value: nextValue });
        },
        clearValue() {
            send({ type: "VALUE.CLEAR" });
        },
        getItemState,
    };
}
