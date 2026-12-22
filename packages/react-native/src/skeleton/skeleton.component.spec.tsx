import { useState } from "react";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { beforeAll, describe, expect, it } from "vitest";

import { Skeleton } from ".";
import { PureformProvider } from "..";
import { animated } from "../engine";
import { presetRegistry } from "../testing/registry";
import type { TestRegistry } from "../testing/registry";
import { byTestId, computed, mount, settle } from "../testing/render";

let registry: TestRegistry;

beforeAll(async () => {
    registry = await presetRegistry(["skeleton"]);
});

const render = async (
    node: ReactNode,
    engine = animated,
    motion?: "reduce",
) => {
    await mount(
        <PureformProvider registry={registry} engine={engine} motion={motion}>
            {node}
        </PureformProvider>,
    );
    await settle(50);
};

describe("Skeleton", () => {
    it("renders loading placeholder with aria-busy and hidden content", async () => {
        await render(
            <Skeleton label="Loading card">
                <Text>Loaded text</Text>
            </Skeleton>,
        );
        const root = byTestId("pf-skeleton-root");
        expect(root.getAttribute("aria-busy")).toBe("true");
        expect(root.getAttribute("role")).toBe("status");
        expect(root.getAttribute("aria-label")).toBe("Loading card");
        expect(computed("pf-skeleton-placeholder").display).not.toBe("none");
        expect(computed("pf-skeleton-placeholder").backgroundColor).not.toBe(
            "rgba(0, 0, 0, 0)",
        );
        expect(computed("pf-skeleton-content").opacity).toBe("0");
    });

    it("supports circle shape and shimmer animation", async () => {
        await render(<Skeleton shape="circle" animation="shimmer" />);
        expect(computed("pf-skeleton-root").width).toBe("40px");
        expect(computed("pf-skeleton-root").height).toBe("40px");
        expect(computed("pf-skeleton-shimmer").opacity).toBe("0.85");
        expect(computed("pf-skeleton-shimmer").backgroundColor).not.toBe(
            "rgba(0, 0, 0, 0)",
        );
    });

    it("hides placeholder and reveals content when loading becomes false", async () => {
        let setLoading!: (next: boolean) => void;
        function Harness() {
            const [loading, set] = useState(true);
            setLoading = set;
            return (
                <Skeleton loading={loading}>
                    <Text>Ready</Text>
                </Skeleton>
            );
        }
        await render(<Harness />);
        expect(byTestId("pf-skeleton-root").getAttribute("aria-busy")).toBe(
            "true",
        );

        setLoading(false);
        await settle(50);

        expect(byTestId("pf-skeleton-root").getAttribute("aria-busy")).toBe(
            "false",
        );
        expect(computed("pf-skeleton-placeholder").display).toBe("none");
        expect(computed("pf-skeleton-content").opacity).toBe("1");
    });
});
