import type { ReactElement } from "react";

import { PureformProvider } from "..";
import { overlaysRegistry } from "../__fixtures__/registry";
import { Button } from "../button";
import { Dialog } from "../dialog";
import { SideSheet } from "../side-sheet";

export type SsrFixtureName = "side-sheet" | "dialog";

const bump = (counts: Record<string, number>, key: string): void => {
    counts[key] = (counts[key] ?? 0) + 1;
};

function Counted({
    counts,
    name,
    tag: Tag = "div",
    text,
}: {
    readonly counts: Record<string, number>;
    readonly name: string;
    readonly tag?: "nav" | "span" | "div" | "svg";
    readonly text?: string;
}): ReactElement {
    bump(counts, name);
    return (
        <Tag
            data-testid={`counted-${name}`}
            viewBox={Tag === "svg" ? "0 0 24 24" : undefined}
        >
            {text}
        </Tag>
    );
}

function CountedButton({
    counts,
    name,
    label,
}: {
    readonly counts: Record<string, number>;
    readonly name: string;
    readonly label: string;
}): ReactElement {
    bump(counts, name);
    return <Button label={label} />;
}

export function SsrFixture({
    name,
    counts,
}: {
    readonly name: SsrFixtureName;
    readonly counts: Record<string, number>;
}): ReactElement {
    return (
        <PureformProvider registry={overlaysRegistry()}>
            {name === "side-sheet" ? (
                <SideSheet
                    open
                    portalled={false}
                    trigger="Open"
                    headline={
                        <Counted
                            counts={counts}
                            name="headline"
                            tag="span"
                            text="Navigation"
                        />
                    }
                    closeIcon={
                        <Counted counts={counts} name="closeIcon" tag="svg" />
                    }
                    backIcon={
                        <Counted counts={counts} name="backIcon" tag="svg" />
                    }
                    onBack={() => {}}
                    body={
                        <Counted
                            counts={counts}
                            name="body"
                            tag="nav"
                            text="Sidebar"
                        />
                    }
                    actions={
                        <CountedButton
                            counts={counts}
                            name="actions"
                            label="Save"
                        />
                    }
                />
            ) : (
                <Dialog
                    open
                    portalled={false}
                    trigger="Discard"
                    icon={<Counted counts={counts} name="icon" tag="svg" />}
                    headline={
                        <Counted
                            counts={counts}
                            name="headline"
                            tag="span"
                            text="Discard draft?"
                        />
                    }
                    body={
                        <Counted
                            counts={counts}
                            name="body"
                            tag="div"
                            text="Your changes will be lost."
                        />
                    }
                    actions={
                        <CountedButton
                            counts={counts}
                            name="actions"
                            label="Discard"
                        />
                    }
                />
            )}
        </PureformProvider>
    );
}
