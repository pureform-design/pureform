import { Dynamic } from "@solidjs/web";
import type { JSX } from "@solidjs/web";
import { untrack } from "solid-js";

import { PureformProvider } from "..";
import { overlaysRegistry } from "../__fixtures__/registry";
import { Button } from "../button";
import { Dialog } from "../dialog";
import { SideSheet } from "../side-sheet";

export type SsrFixtureName = "side-sheet" | "dialog" | "dialog-no-icon";

const bump = (counts: Record<string, number>, key: string): void => {
    counts[key] = (counts[key] ?? 0) + 1;
};

function Counted(props: {
    readonly counts: Record<string, number>;
    readonly name: string;
    readonly tag?: "nav" | "span" | "div" | "svg";
    readonly text?: string;
}): JSX.Element {
    untrack(() => bump(props.counts, props.name));
    return (
        <Dynamic
            component={props.tag ?? "div"}
            data-testid={`counted-${props.name}`}
            viewBox={props.tag === "svg" ? "0 0 24 24" : undefined}
        >
            {props.text}
        </Dynamic>
    );
}

function CountedButton(props: {
    readonly counts: Record<string, number>;
    readonly name: string;
    readonly label: string;
}): JSX.Element {
    untrack(() => bump(props.counts, props.name));
    return <Button label={props.label} />;
}

export function SsrFixture(props: {
    readonly name: SsrFixtureName;
    readonly counts: Record<string, number>;
}): JSX.Element {
    return (
        <PureformProvider registry={overlaysRegistry()}>
            {props.name === "side-sheet" ? (
                <SideSheet
                    open
                    portalled={false}
                    trigger="Open"
                    headline={
                        <Counted
                            counts={props.counts}
                            name="headline"
                            tag="span"
                            text="Navigation"
                        />
                    }
                    closeIcon={
                        <Counted
                            counts={props.counts}
                            name="closeIcon"
                            tag="svg"
                        />
                    }
                    backIcon={
                        <Counted
                            counts={props.counts}
                            name="backIcon"
                            tag="svg"
                        />
                    }
                    onBack={() => {}}
                    body={
                        <Counted
                            counts={props.counts}
                            name="body"
                            tag="nav"
                            text="Sidebar"
                        />
                    }
                    actions={
                        <CountedButton
                            counts={props.counts}
                            name="actions"
                            label="Save"
                        />
                    }
                />
            ) : props.name === "dialog" ? (
                <Dialog
                    open
                    portalled={false}
                    trigger="Discard"
                    icon={
                        <Counted counts={props.counts} name="icon" tag="svg" />
                    }
                    headline={
                        <Counted
                            counts={props.counts}
                            name="headline"
                            tag="span"
                            text="Discard draft?"
                        />
                    }
                    body={
                        <Counted
                            counts={props.counts}
                            name="body"
                            tag="div"
                            text="Your changes will be lost."
                        />
                    }
                    actions={
                        <CountedButton
                            counts={props.counts}
                            name="actions"
                            label="Discard"
                        />
                    }
                />
            ) : (
                <Dialog
                    open
                    portalled={false}
                    trigger="Discard"
                    headline={
                        <Counted
                            counts={props.counts}
                            name="headline"
                            tag="span"
                            text="Discard draft?"
                        />
                    }
                    body={
                        <Counted
                            counts={props.counts}
                            name="body"
                            tag="div"
                            text="Your changes will be lost."
                        />
                    }
                    actions={
                        <CountedButton
                            counts={props.counts}
                            name="actions"
                            label="Discard"
                        />
                    }
                />
            )}
        </PureformProvider>
    );
}
