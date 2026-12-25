import { describe, expect, expectTypeOf, it } from "vitest";

import {
    EMPTY_PROVIDER_ICONS,
    lookupProviderIcon,
    mergeProviderIcons,
} from "./icons";
import type {
    ComponentIconOverrides,
    IconComponentName,
    IconRoleFor,
    ProviderIcons,
} from "./icons";

describe("provider icons helpers", () => {
    it("merges top-level semantic icons and per-component overrides with inner winning", () => {
        const outer: ProviderIcons<string> = {
            close: "outer-close",
            check: "outer-check",
            components: {
                copyButton: { copy: "outer-copy", copied: "outer-copied" },
            },
        };
        const inner: ProviderIcons<string> = {
            close: "inner-close",
            components: {
                copyButton: { copy: "inner-copy" },
            },
        };
        const merged = mergeProviderIcons(outer, inner);
        expect(lookupProviderIcon(merged, "snackbar", "close", "close")).toBe(
            "inner-close",
        );
        expect(lookupProviderIcon(merged, "checkbox", "check", "check")).toBe(
            "outer-check",
        );
        expect(lookupProviderIcon(merged, "copyButton", "copy", "copy")).toBe(
            "inner-copy",
        );
        expect(
            lookupProviderIcon(merged, "copyButton", "copied", "check"),
        ).toBe("outer-copied");
        expect(
            lookupProviderIcon(
                EMPTY_PROVIDER_ICONS,
                "copyButton",
                "copy",
                "copy",
            ),
        ).toBeUndefined();
        expect(
            lookupProviderIcon(
                EMPTY_PROVIDER_ICONS,
                "copyButton",
                "copy",
                "toString",
            ),
        ).toBeUndefined();
    });

    it("includes composite component icon roles in IconComponentName, IconRoleFor, and ComponentIconOverrides", () => {
        expectTypeOf<"copyButton">().toExtend<IconComponentName>();
        expectTypeOf<IconRoleFor<"copyButton">>().toEqualTypeOf<
            "copy" | "copied"
        >();
        const overrides: ComponentIconOverrides<string> = {
            copyButton: { copy: "C", copied: "K" },
        };
        expect(overrides.copyButton?.copy).toBe("C");
    });
});
