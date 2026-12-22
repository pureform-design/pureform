import { testIds } from "@pureform/anatomy";
import { createSignal } from "solid-js";
import { describe, expect, it } from "vitest";

import { Skeleton } from ".";
import { PureformProvider } from "..";
import { displayRegistry } from "../__fixtures__/registry";
import { byTestId, mount, settle } from "../testing/mount";

const withRegistry = (view: () => unknown) =>
    mount(() => (
        <PureformProvider registry={displayRegistry()}>
            {view() as never}
        </PureformProvider>
    ));

describe("Skeleton", () => {
    it("renders loading state by default with placeholder, shimmer, and hidden content", async () => {
        withRegistry(() => (
            <Skeleton label="Loading profile">
                <span>Profile</span>
            </Skeleton>
        ));
        await settle();
        const ids = testIds.skeleton;
        const root = byTestId(ids.root);
        const placeholder = byTestId(ids.placeholder);
        const shimmer = byTestId(ids.shimmer);
        const content = byTestId(ids.content);

        expect(root.getAttribute("data-state")).toBe("loading");
        expect(root.getAttribute("aria-busy")).toBe("true");
        expect(root.getAttribute("role")).toBe("status");
        expect(root.getAttribute("aria-label")).toBe("Loading profile");
        expect(placeholder.parentElement).toBe(root);
        expect(shimmer.parentElement).toBe(placeholder);
        expect(content.parentElement).toBe(root);
        expect(placeholder.hidden).toBe(false);
        expect(content.getAttribute("aria-hidden")).toBe("true");
        expect(content.inert).toBe(true);
        expect(root.className).toContain("skeleton--loading-true");
    });

    it("passes shape and animation variants", async () => {
        withRegistry(() => <Skeleton shape="circle" animation="shimmer" />);
        await settle();
        const cls = byTestId(testIds.skeleton.root).className;
        expect(cls).toContain("skeleton--shape-circle");
        expect(cls).toContain("skeleton--animation-shimmer");
    });

    it("reveals content when controlled loading switches to false", async () => {
        let setLoading!: (next: boolean) => void;
        withRegistry(() => {
            const [loading, set] = createSignal(true);
            setLoading = set;
            return (
                <Skeleton loading={loading()}>
                    <span>Loaded</span>
                </Skeleton>
            );
        });
        await settle();
        const ids = testIds.skeleton;
        expect(byTestId(ids.root).getAttribute("data-state")).toBe("loading");

        setLoading(false);
        await settle();

        expect(byTestId(ids.root).getAttribute("data-state")).toBe("loaded");
        expect(byTestId(ids.root).hasAttribute("aria-busy")).toBe(false);
        expect(byTestId(ids.placeholder).hidden).toBe(true);
        expect(byTestId(ids.content).hasAttribute("aria-hidden")).toBe(false);
        expect(byTestId(ids.content).inert).toBe(false);
        expect(byTestId(ids.root).className).toContain(
            "skeleton--loading-false",
        );
    });

    it("composes from its parts", async () => {
        withRegistry(() => (
            <Skeleton.Root testId="card" defaultLoading={false}>
                <Skeleton.Placeholder>
                    <Skeleton.Shimmer />
                </Skeleton.Placeholder>
                <Skeleton.Content>Ready</Skeleton.Content>
            </Skeleton.Root>
        ));
        await settle();
        expect(byTestId("card-root").getAttribute("data-state")).toBe("loaded");
        expect(byTestId("card-shimmer").getAttribute("data-pf-part")).toBe(
            "shimmer",
        );
    });
});
