import { tagId } from "./tags-input.machine";
import type {
    TagsInputApi,
    TagsInputItemProps,
    TagsInputItemState,
    TagsInputService,
} from "./tags-input.types";

const defaultDeleteLabel = (value: string) => `delete tag ${value}`;

export function createTagsInputApi(service: TagsInputService): TagsInputApi {
    const id = service.prop("id");
    const customIds = service.prop("ids");
    const translations = service.prop("translations");

    const ids: TagsInputApi["ids"] = {
        root: customIds?.root ?? `tags-input:${id}`,
        input: customIds?.input ?? `tags-input:${id}:input`,
        hiddenInput: customIds?.hiddenInput ?? `tags-input:${id}:hidden-input`,
        clearBtn: customIds?.clearBtn ?? `tags-input:${id}:clear-btn`,
        label: customIds?.label ?? `tags-input:${id}:label`,
        control: customIds?.control ?? `tags-input:${id}:control`,
        item: (opts) => tagId({ id, ids: customIds }, opts.value, opts.index),
        itemDeleteTrigger: (opts) =>
            customIds?.itemDeleteTrigger?.(opts) ??
            `tags-input:${id}:tag-delete:${opts.value}:${opts.index}`,
        itemInput: (opts) =>
            customIds?.itemInput?.(opts) ??
            `tags-input:${id}:tag-input:${opts.value}:${opts.index}`,
    };

    const disabled =
        service.prop("disabled") || service.context.get("fieldsetDisabled");
    const highlightedTagId = service.context.get("highlightedTagId");
    const editedTagId = service.context.get("editedTagId");

    return {
        empty: service.computed("empty"),
        atMax: service.computed("isAtMax"),
        count: service.computed("count"),
        value: service.context.get("value"),
        valueAsString: service.computed("valueAsString"),
        inputValue: service.context.get("inputValue"),
        focused: service.context.get("focused"),
        editing: service.state.matches("editing:tag"),
        highlightedTagId,
        editedTagId,
        editedTagValue: service.context.get("editedTagValue"),
        disabled,
        invalid: service.prop("invalid"),
        required: service.prop("required"),
        readOnly: service.prop("readOnly"),
        editable: service.prop("editable"),
        dir: service.prop("dir"),
        placeholder: service.prop("placeholder"),
        name: service.prop("name"),
        form: service.prop("form"),
        maxLength: service.prop("maxLength"),
        ids,

        getItemState(props: TagsInputItemProps): TagsInputItemState {
            const itemId = ids.item(props);
            return {
                id: itemId,
                editing: editedTagId === itemId,
                highlighted: highlightedTagId === itemId,
                disabled: Boolean(disabled || props.disabled),
            };
        },

        getDeleteTagTriggerLabel(value: string) {
            return (translations?.deleteTagTriggerLabel ?? defaultDeleteLabel)(
                value,
            );
        },

        focus() {
            service.send({ type: "INPUT.FOCUS" });
        },
        addValue(value: string) {
            service.send({ type: "VALUE.ADD", value });
        },
        setValue(value: readonly string[]) {
            service.send({ type: "VALUE.SET", value });
        },
        clearValue(id?: string) {
            service.send({ type: "VALUE.CLEAR", id });
        },
        setValueAtIndex(index: number, value: string) {
            service.send({ type: "VALUE.UPDATE", index, value });
        },
        setInputValue(value: string) {
            service.send({ type: "INPUT.SET", value });
        },
        clearInputValue() {
            service.send({ type: "INPUT.CLEAR" });
        },
    };
}
