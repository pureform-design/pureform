import { act } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { commands } from "vitest/browser";

import { settle } from "./testing/render";
import { SsrFixture, type SsrFixtureName } from "./testing/ssr-fixtures";

let roots: Root[] = [];

afterEach(async () => {
    await act(async () => {
        for (const root of roots) root.unmount();
    });
    roots = [];
    document.body.innerHTML = "";
});

const hydrateFixture = async (name: SsrFixtureName) => {
    const server = await commands.renderOnServer(name);
    const host = document.createElement("div");
    host.innerHTML = server.html;
    document.body.append(host);

    const warnings: unknown[][] = [];
    const errors: unknown[][] = [];
    const recoverableErrors: unknown[] = [];
    const warnSpy = vi
        .spyOn(console, "warn")
        .mockImplementation((...args) => warnings.push(args));
    const errorSpy = vi
        .spyOn(console, "error")
        .mockImplementation((...args) => errors.push(args));

    const clientCounts: Record<string, number> = {};
    try {
        await act(async () => {
            const root = hydrateRoot(
                host,
                <SsrFixture name={name} counts={clientCounts} />,
                {
                    onRecoverableError: (error) => {
                        recoverableErrors.push(error);
                    },
                },
            );
            roots.push(root);
        });
        await settle();
    } finally {
        warnSpy.mockRestore();
        errorSpy.mockRestore();
    }
    return {
        host,
        serverCounts: server.counts,
        clientCounts,
        warnings,
        errors,
        recoverableErrors,
    };
};

describe("SSR hydration", () => {
    it("renders SideSheet on the server and hydrates without mismatches", async () => {
        const {
            host,
            serverCounts,
            clientCounts,
            warnings,
            errors,
            recoverableErrors,
        } = await hydrateFixture("side-sheet");

        expect(serverCounts).toEqual({
            headline: 1,
            backIcon: 1,
            closeIcon: 1,
            body: 1,
            actions: 1,
        });
        expect(clientCounts).toEqual({
            headline: 1,
            backIcon: 1,
            closeIcon: 1,
            body: 1,
            actions: 1,
        });
        expect(recoverableErrors).toEqual([]);
        expect(warnings).toEqual([]);
        expect(errors).toEqual([]);
        expect(
            host.querySelector('[data-testid="counted-body"]')?.textContent,
        ).toBe("Sidebar");
    });

    it("renders Dialog on the server and hydrates without mismatches", async () => {
        const {
            host,
            serverCounts,
            clientCounts,
            warnings,
            errors,
            recoverableErrors,
        } = await hydrateFixture("dialog");

        expect(serverCounts).toEqual({
            icon: 1,
            headline: 1,
            body: 1,
            actions: 1,
        });
        expect(clientCounts).toEqual({
            icon: 1,
            headline: 1,
            body: 1,
            actions: 1,
        });
        expect(recoverableErrors).toEqual([]);
        expect(warnings).toEqual([]);
        expect(errors).toEqual([]);
        expect(
            host.querySelector('[data-testid="counted-body"]')?.textContent,
        ).toBe("Your changes will be lost.");
    });
});
