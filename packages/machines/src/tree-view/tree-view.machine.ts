import { createMachine } from "@pureform/fsm-core";

import { TreeCollection } from "./tree-view.collection";
import type { TreeViewSchema } from "./tree-view.types";

const sameArray = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((v, i) => v === b[i]);

const unique = (values: readonly string[]): string[] =>
    Array.from(new Set(values));

export const branchTextId = (nodeId: string): string => `${nodeId}:text`;

export const machine = createMachine<TreeViewSchema>({
    props({ props }) {
        return {
            id: "",
            dir: "ltr",
            collection: new TreeCollection({ rootNode: {} }),
            selectionMode: "single",
            expandOnClick: true,
            typeahead: true,
            ...props,
        };
    },

    refs() {
        return {
            anchorValue: null,
            typeaheadBuffer: "",
            typeaheadTimer: null,
            onStop: null,
        };
    },

    effects: ["cleanupOnStop"],

    context({ bindable, prop }) {
        return {
            expandedValue: bindable<string[]>(() => ({
                defaultValue: prop("defaultExpandedValue") ?? [],
                value: prop("expandedValue"),
            })),
            selectedValue: bindable<string[]>(() => ({
                defaultValue: prop("defaultSelectedValue") ?? [],
                value: prop("selectedValue"),
            })),
            focusedValue: bindable<string | null>(() => ({
                defaultValue: prop("defaultFocusedValue") ?? null,
                value: prop("focusedValue"),
            })),
        };
    },

    initialState() {
        return "idle";
    },

    states: {
        idle: {
            on: {
                "NODE.CLICK": { actions: ["handleNodeClick"] },
                "NODE.FOCUS": { actions: ["setFocusedFromEvent"] },
                "NODE.BLUR": { actions: ["clearFocused"] },
                "NODE.ARROW_DOWN": { actions: ["focusNext"] },
                "NODE.ARROW_UP": { actions: ["focusPrev"] },
                "NODE.ARROW_RIGHT": { actions: ["handleArrowRight"] },
                "NODE.ARROW_LEFT": { actions: ["handleArrowLeft"] },
                "NODE.HOME": { actions: ["focusFirst"] },
                "NODE.END": { actions: ["focusLast"] },
                "NODE.SELECT": { actions: ["selectNode"] },
                "NODE.TOGGLE_EXPAND": { actions: ["toggleExpand"] },
                "NODE.EXPAND_SIBLINGS": { actions: ["expandSiblings"] },
                "NODE.SELECT_ALL": { actions: ["selectAll"] },
                "NODE.TYPEAHEAD": { actions: ["typeahead"] },
                "EXPANDED.SET": { actions: ["setExpanded"] },
                "EXPANDED.EXPAND": { actions: ["expandNodes"] },
                "EXPANDED.COLLAPSE": { actions: ["collapseNodes"] },
                "SELECTED.SET": { actions: ["setSelected"] },
                "SELECTED.SELECT": { actions: ["selectNodes"] },
                "SELECTED.DESELECT": { actions: ["deselectNodes"] },
                "FOCUSED.SET": { actions: ["setFocused"] },
            },
        },
    },

    implementations: {
        effects: {
            cleanupOnStop({ refs }) {
                return () => {
                    const timer = refs.get("typeaheadTimer");
                    if (timer) {
                        clearTimeout(timer);
                        refs.set("typeaheadTimer", null);
                    }
                    refs.set("typeaheadBuffer", "");
                    refs.get("onStop")?.();
                };
            },
        },
        guards: {},
        actions: {
            handleNodeClick({ context, prop, refs, event }) {
                if (event.type !== "NODE.CLICK") return;
                const collection = prop("collection");
                const expanded = context.get("expandedValue");
                const entry = collection.findVisibleNode(event.value, expanded);
                if (entry?.disabled) return;

                if (context.get("focusedValue") !== event.value) {
                    context.set("focusedValue", event.value);
                    prop("onFocusChange")?.({ focusedValue: event.value });
                }

                const mode = prop("selectionMode") ?? "single";
                const prevSelected = context.get("selectedValue");
                let nextSelected: string[];
                if (mode === "multiple") {
                    if (event.shiftKey && refs.get("anchorValue")) {
                        nextSelected = collection.getRangeValues(
                            refs.get("anchorValue")!,
                            event.value,
                            expanded,
                        );
                    } else if (event.ctrlKey || event.metaKey) {
                        nextSelected = prevSelected.includes(event.value)
                            ? prevSelected.filter((v) => v !== event.value)
                            : [...prevSelected, event.value];
                        refs.set("anchorValue", event.value);
                    } else {
                        nextSelected = [event.value];
                        refs.set("anchorValue", event.value);
                    }
                } else {
                    nextSelected = [event.value];
                    refs.set("anchorValue", event.value);
                }

                if (!sameArray(prevSelected, nextSelected)) {
                    context.set("selectedValue", nextSelected);
                    prop("onSelectionChange")?.({
                        selectedValue: nextSelected,
                        focusedValue: event.value,
                    });
                }

                if (event.isBranch && prop("expandOnClick") !== false) {
                    const nextExpanded = expanded.includes(event.value)
                        ? expanded.filter((v) => v !== event.value)
                        : [...expanded, event.value];
                    context.set("expandedValue", nextExpanded);
                    prop("onExpandedChange")?.({
                        expandedValue: nextExpanded,
                        focusedValue: event.value,
                    });
                }
            },

            setFocusedFromEvent({ context, prop, event }) {
                if (event.type !== "NODE.FOCUS") return;
                if (context.get("focusedValue") === event.value) return;
                context.set("focusedValue", event.value);
                prop("onFocusChange")?.({ focusedValue: event.value });
            },

            clearFocused({ context, prop }) {
                if (context.get("focusedValue") === null) return;
                context.set("focusedValue", null);
                prop("onFocusChange")?.({ focusedValue: null });
            },

            focusNext({ context, prop, refs, event }) {
                if (event.type !== "NODE.ARROW_DOWN") return;
                const collection = prop("collection");
                const expanded = context.get("expandedValue");
                const current = context.get("focusedValue");
                const next = current
                    ? collection.getNextNode(current, expanded)
                    : collection.getFirstNode(expanded);
                if (!next) return;
                if (next.value !== current) {
                    context.set("focusedValue", next.value);
                    prop("onFocusChange")?.({ focusedValue: next.value });
                }
                if (
                    event.shiftKey &&
                    (prop("selectionMode") ?? "single") === "multiple"
                ) {
                    const anchor =
                        refs.get("anchorValue") ?? current ?? next.value;
                    if (refs.get("anchorValue") === null) {
                        refs.set("anchorValue", anchor);
                    }
                    const nextSelected = collection.getRangeValues(
                        anchor,
                        next.value,
                        expanded,
                    );
                    if (
                        !sameArray(context.get("selectedValue"), nextSelected)
                    ) {
                        context.set("selectedValue", nextSelected);
                        prop("onSelectionChange")?.({
                            selectedValue: nextSelected,
                            focusedValue: next.value,
                        });
                    }
                }
            },

            focusPrev({ context, prop, refs, event }) {
                if (event.type !== "NODE.ARROW_UP") return;
                const collection = prop("collection");
                const expanded = context.get("expandedValue");
                const current = context.get("focusedValue");
                const prev = current
                    ? collection.getPrevNode(current, expanded)
                    : collection.getLastNode(expanded);
                if (!prev) return;
                if (prev.value !== current) {
                    context.set("focusedValue", prev.value);
                    prop("onFocusChange")?.({ focusedValue: prev.value });
                }
                if (
                    event.shiftKey &&
                    (prop("selectionMode") ?? "single") === "multiple"
                ) {
                    const anchor =
                        refs.get("anchorValue") ?? current ?? prev.value;
                    if (refs.get("anchorValue") === null) {
                        refs.set("anchorValue", anchor);
                    }
                    const nextSelected = collection.getRangeValues(
                        anchor,
                        prev.value,
                        expanded,
                    );
                    if (
                        !sameArray(context.get("selectedValue"), nextSelected)
                    ) {
                        context.set("selectedValue", nextSelected);
                        prop("onSelectionChange")?.({
                            selectedValue: nextSelected,
                            focusedValue: prev.value,
                        });
                    }
                }
            },

            focusFirst({ context, prop, refs, event }) {
                if (event.type !== "NODE.HOME") return;
                const collection = prop("collection");
                const expanded = context.get("expandedValue");
                const current = context.get("focusedValue");
                const first = collection.getFirstNode(expanded);
                if (!first) return;
                if (first.value !== current) {
                    context.set("focusedValue", first.value);
                    prop("onFocusChange")?.({ focusedValue: first.value });
                }
                if (
                    event.shiftKey &&
                    (prop("selectionMode") ?? "single") === "multiple"
                ) {
                    const anchor =
                        refs.get("anchorValue") ?? current ?? first.value;
                    if (refs.get("anchorValue") === null) {
                        refs.set("anchorValue", anchor);
                    }
                    const nextSelected = collection.getRangeValues(
                        anchor,
                        first.value,
                        expanded,
                    );
                    if (
                        !sameArray(context.get("selectedValue"), nextSelected)
                    ) {
                        context.set("selectedValue", nextSelected);
                        prop("onSelectionChange")?.({
                            selectedValue: nextSelected,
                            focusedValue: first.value,
                        });
                    }
                }
            },

            focusLast({ context, prop, refs, event }) {
                if (event.type !== "NODE.END") return;
                const collection = prop("collection");
                const expanded = context.get("expandedValue");
                const current = context.get("focusedValue");
                const last = collection.getLastNode(expanded);
                if (!last) return;
                if (last.value !== current) {
                    context.set("focusedValue", last.value);
                    prop("onFocusChange")?.({ focusedValue: last.value });
                }
                if (
                    event.shiftKey &&
                    (prop("selectionMode") ?? "single") === "multiple"
                ) {
                    const anchor =
                        refs.get("anchorValue") ?? current ?? last.value;
                    if (refs.get("anchorValue") === null) {
                        refs.set("anchorValue", anchor);
                    }
                    const nextSelected = collection.getRangeValues(
                        anchor,
                        last.value,
                        expanded,
                    );
                    if (
                        !sameArray(context.get("selectedValue"), nextSelected)
                    ) {
                        context.set("selectedValue", nextSelected);
                        prop("onSelectionChange")?.({
                            selectedValue: nextSelected,
                            focusedValue: last.value,
                        });
                    }
                }
            },

            handleArrowRight({ context, prop }) {
                const current = context.get("focusedValue");
                if (!current) return;
                const collection = prop("collection");
                const expanded = context.get("expandedValue");
                const entry = collection.findVisibleNode(current, expanded);
                if (!entry || !entry.isBranch || entry.disabled) return;
                if (!expanded.includes(current)) {
                    const nextExpanded = [...expanded, current];
                    context.set("expandedValue", nextExpanded);
                    prop("onExpandedChange")?.({
                        expandedValue: nextExpanded,
                        focusedValue: current,
                    });
                } else {
                    const firstChild = collection.getFirstChildValue(current);
                    if (firstChild) {
                        context.set("focusedValue", firstChild);
                        prop("onFocusChange")?.({ focusedValue: firstChild });
                    }
                }
            },

            handleArrowLeft({ context, prop }) {
                const current = context.get("focusedValue");
                if (!current) return;
                const collection = prop("collection");
                const expanded = context.get("expandedValue");
                const entry = collection.findVisibleNode(current, expanded);
                if (!entry) return;
                if (
                    entry.isBranch &&
                    !entry.disabled &&
                    expanded.includes(current)
                ) {
                    const nextExpanded = expanded.filter((v) => v !== current);
                    context.set("expandedValue", nextExpanded);
                    prop("onExpandedChange")?.({
                        expandedValue: nextExpanded,
                        focusedValue: current,
                    });
                } else if (entry.parentValue) {
                    context.set("focusedValue", entry.parentValue);
                    prop("onFocusChange")?.({
                        focusedValue: entry.parentValue,
                    });
                }
            },

            selectNode({ context, prop, refs, event }) {
                if (event.type !== "NODE.SELECT") return;
                const collection = prop("collection");
                const expanded = context.get("expandedValue");
                const entry = collection.findVisibleNode(event.value, expanded);
                if (entry?.disabled) return;

                const mode = prop("selectionMode") ?? "single";
                const prevSelected = context.get("selectedValue");
                let nextSelected: string[];
                if (mode === "multiple") {
                    if (event.shiftKey && refs.get("anchorValue")) {
                        nextSelected = collection.getRangeValues(
                            refs.get("anchorValue")!,
                            event.value,
                            expanded,
                        );
                    } else if (event.toggle) {
                        nextSelected = prevSelected.includes(event.value)
                            ? prevSelected.filter((v) => v !== event.value)
                            : [...prevSelected, event.value];
                        refs.set("anchorValue", event.value);
                    } else {
                        nextSelected = [event.value];
                        refs.set("anchorValue", event.value);
                    }
                } else {
                    nextSelected = [event.value];
                    refs.set("anchorValue", event.value);
                }

                if (!sameArray(prevSelected, nextSelected)) {
                    context.set("selectedValue", nextSelected);
                    prop("onSelectionChange")?.({
                        selectedValue: nextSelected,
                        focusedValue: context.get("focusedValue"),
                    });
                }
            },

            toggleExpand({ context, prop, event }) {
                if (event.type !== "NODE.TOGGLE_EXPAND") return;
                const expanded = context.get("expandedValue");
                const nextExpanded = expanded.includes(event.value)
                    ? expanded.filter((v) => v !== event.value)
                    : [...expanded, event.value];
                context.set("expandedValue", nextExpanded);
                prop("onExpandedChange")?.({
                    expandedValue: nextExpanded,
                    focusedValue: context.get("focusedValue"),
                });
            },

            expandSiblings({ context, prop, event }) {
                if (event.type !== "NODE.EXPAND_SIBLINGS") return;
                const expanded = context.get("expandedValue");
                const siblings = prop("collection").getSiblingBranchValues(
                    event.value,
                    expanded,
                );
                const nextExpanded = unique([...expanded, ...siblings]);
                if (sameArray(expanded, nextExpanded)) return;
                context.set("expandedValue", nextExpanded);
                prop("onExpandedChange")?.({
                    expandedValue: nextExpanded,
                    focusedValue: context.get("focusedValue"),
                });
            },

            selectAll({ context, prop }) {
                if ((prop("selectionMode") ?? "single") !== "multiple") return;
                const all = prop("collection")
                    .getVisibleNodes(context.get("expandedValue"))
                    .filter((entry) => !entry.disabled)
                    .map((entry) => entry.value);
                if (sameArray(context.get("selectedValue"), all)) return;
                context.set("selectedValue", all);
                prop("onSelectionChange")?.({
                    selectedValue: all,
                    focusedValue: context.get("focusedValue"),
                });
            },

            typeahead({ context, prop, refs, event }) {
                if (event.type !== "NODE.TYPEAHEAD") return;
                if (prop("typeahead") === false) return;
                const prevTimer = refs.get("typeaheadTimer");
                if (prevTimer) clearTimeout(prevTimer);
                const buffer = refs.get("typeaheadBuffer") + event.key;
                refs.set("typeaheadBuffer", buffer);
                refs.set(
                    "typeaheadTimer",
                    setTimeout(() => {
                        refs.set("typeaheadBuffer", "");
                        refs.set("typeaheadTimer", null);
                    }, 350),
                );
                const match = prop("collection").searchByTypeahead(
                    buffer,
                    context.get("focusedValue"),
                    context.get("expandedValue"),
                );
                if (!match || match.value === context.get("focusedValue")) {
                    return;
                }
                context.set("focusedValue", match.value);
                prop("onFocusChange")?.({ focusedValue: match.value });
            },

            setExpanded({ context, prop, event }) {
                if (event.type !== "EXPANDED.SET") return;
                const next = unique(event.value);
                if (sameArray(context.get("expandedValue"), next)) return;
                context.set("expandedValue", next);
                prop("onExpandedChange")?.({
                    expandedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            expandNodes({ context, prop, event }) {
                if (event.type !== "EXPANDED.EXPAND") return;
                const targets =
                    event.value ?? prop("collection").getBranchValues();
                const next = unique([
                    ...context.get("expandedValue"),
                    ...targets,
                ]);
                if (sameArray(context.get("expandedValue"), next)) return;
                context.set("expandedValue", next);
                prop("onExpandedChange")?.({
                    expandedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            collapseNodes({ context, prop, event }) {
                if (event.type !== "EXPANDED.COLLAPSE") return;
                const prev = context.get("expandedValue");
                const next =
                    event.value === undefined
                        ? []
                        : prev.filter((v) => !event.value!.includes(v));
                if (sameArray(prev, next)) return;
                context.set("expandedValue", next);
                prop("onExpandedChange")?.({
                    expandedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            setSelected({ context, prop, event }) {
                if (event.type !== "SELECTED.SET") return;
                const next = unique(event.value);
                if (sameArray(context.get("selectedValue"), next)) return;
                context.set("selectedValue", next);
                prop("onSelectionChange")?.({
                    selectedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            selectNodes({ context, prop, event }) {
                if (event.type !== "SELECTED.SELECT") return;
                const targets =
                    event.value ??
                    prop("collection")
                        .getVisibleNodes(context.get("expandedValue"))
                        .filter((entry) => !entry.disabled)
                        .map((entry) => entry.value);
                const next = unique([
                    ...context.get("selectedValue"),
                    ...targets,
                ]);
                if (sameArray(context.get("selectedValue"), next)) return;
                context.set("selectedValue", next);
                prop("onSelectionChange")?.({
                    selectedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            deselectNodes({ context, prop, event }) {
                if (event.type !== "SELECTED.DESELECT") return;
                const prev = context.get("selectedValue");
                const next =
                    event.value === undefined
                        ? []
                        : prev.filter((v) => !event.value!.includes(v));
                if (sameArray(prev, next)) return;
                context.set("selectedValue", next);
                prop("onSelectionChange")?.({
                    selectedValue: next,
                    focusedValue: context.get("focusedValue"),
                });
            },

            setFocused({ context, prop, event }) {
                if (event.type !== "FOCUSED.SET") return;
                if (context.get("focusedValue") === event.value) return;
                context.set("focusedValue", event.value);
                prop("onFocusChange")?.({ focusedValue: event.value });
            },
        },
    },
});
