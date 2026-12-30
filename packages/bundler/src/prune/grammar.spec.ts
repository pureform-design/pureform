import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";

import {
    extractStaticStrings,
    findLeadingJsdoc,
    manifestToWrapperSignature,
    parsePureformJsdoc,
    resolveWrapperSignature,
    wrapperSignatureToManifest,
} from "./grammar";
import type { AstNode, SourceComment } from "./grammar";

const parseFirstDecl = (source: string) => {
    const parsed = parseSync("test.tsx", source, { sourceType: "module" });
    expect(parsed.errors).toEqual([]);
    const stmt = parsed.program.body[0] as unknown as AstNode;
    const decl =
        stmt.type === "ExportNamedDeclaration" && stmt.declaration
            ? (stmt.declaration as AstNode)
            : stmt;
    const fnNode =
        decl.type === "FunctionDeclaration"
            ? decl
            : decl.type === "VariableDeclaration"
              ? ((decl.declarations as AstNode[])[0]!.init as AstNode)
              : decl;
    const name =
        decl.type === "FunctionDeclaration"
            ? ((decl.id as AstNode).name as string)
            : (((decl.declarations as AstNode[])[0]!.id as AstNode)
                  .name as string);
    const comment = findLeadingJsdoc(
        source,
        parsed.comments as unknown as SourceComment[],
        stmt.start,
    );
    return { fnNode, name, comment };
};

describe("parsePureformJsdoc", () => {
    it("skips comments without @pureform (fast-path)", () => {
        const source = `/** Just a regular JSDoc comment\n * @param name component\n */\nexport function foo(name: string) {}`;
        const { comment } = parseFirstDecl(source);
        expect(comment).toBeDefined();
        expect(parsePureformJsdoc(source, comment)).toBeUndefined();
    });

    it("parses all @pureform-* tags accurately", () => {
        const source = `/**
 * Docs slot helper.
 * @pureform-component name defaults
 * @pureform-selection opts.selection
 * @pureform-variant opts.tone button.variant
 * @pureform-keep card text
 * @pureform-tokens colors.* radii.md
 * @pureform-safe
 */
export function useDocsSlots(name: string, opts: { selection?: unknown; tone?: string }) {}`;
        const { fnNode, name, comment } = parseFirstDecl(source);
        const jsdoc = parsePureformJsdoc(source, comment);
        expect(jsdoc?.errors).toEqual([]);
        const sig = resolveWrapperSignature({
            name,
            fnNode,
            jsdoc,
            explicitRule: undefined,
            touchesPureform: true,
        });
        expect(sig).toMatchObject({
            name: "useDocsSlots",
            params: { 0: "component" },
            props: {
                selection: "selection",
                tone: {
                    kind: "variant",
                    component: "button",
                    group: "variant",
                },
            },
            optionsArg: 1,
            defaultSelection: "defaults",
            keep: ["card", "text"],
            keepTokens: ["colors.*", "radii.md"],
            safe: true,
            opaque: false,
        });
        expect(sig?.bodyBindings?.locals.get("name")).toBe("component");
        expect(
            sig?.bodyBindings?.memberProps.get("opts")?.get("selection"),
        ).toBe("selection");

        // Round-trip through manifest serialization.
        const manifestWrapper = wrapperSignatureToManifest(sig!);
        const restored = manifestToWrapperSignature(
            "useDocsSlots",
            manifestWrapper,
        );
        expect(restored.params).toEqual(sig!.params);
        expect(restored.props).toEqual(sig!.props);
        expect(restored.defaultSelection).toBe("defaults");
    });

    it("reports diagnostics for invalid JSDoc tags or unknown parameter names", () => {
        const source = `/**
 * @pureform-component missingParam
 * @pureform-unknown-tag foo
 */
export function helper(actualParam: string) {}`;
        const { fnNode, name, comment } = parseFirstDecl(source);
        const jsdoc = parsePureformJsdoc(source, comment);
        const sig = resolveWrapperSignature({
            name,
            fnNode,
            jsdoc,
            explicitRule: undefined,
            touchesPureform: true,
        });
        expect(sig?.errors?.length).toBe(2);
        expect(sig?.errors?.[0]).toContain("unknown Pureform JSDoc tag");
        expect(sig?.errors?.[1]).toContain("missingParam");
    });
});

describe("naming conventions & @pureform-ignore", () => {
    it("activates conventions only when touchesPureform is true", () => {
        const source = `export function helper(componentName: string, selection?: object) {}`;
        const { fnNode, name, comment } = parseFirstDecl(source);
        const jsdoc = parsePureformJsdoc(source, comment);

        expect(
            resolveWrapperSignature({
                name,
                fnNode,
                jsdoc,
                explicitRule: undefined,
                touchesPureform: false,
            }),
        ).toBeUndefined();

        const sig = resolveWrapperSignature({
            name,
            fnNode,
            jsdoc,
            explicitRule: undefined,
            touchesPureform: true,
        });
        expect(sig?.params).toEqual({ 0: "component", 1: "selection" });
    });

    it("does not activate selection convention without paired component or anatomy", () => {
        const source = `export function helper(selection?: object) {}`;
        const { fnNode, name, comment } = parseFirstDecl(source);
        const sig = resolveWrapperSignature({
            name,
            fnNode,
            jsdoc: parsePureformJsdoc(source, comment),
            explicitRule: undefined,
            touchesPureform: true,
        });
        expect(sig).toBeUndefined();
    });

    it("respects bare @pureform-ignore and targeted @pureform-ignore", () => {
        const bareSource = `/** @pureform-ignore */\nexport function helper(componentName: string) {}`;
        const bare = parseFirstDecl(bareSource);
        expect(
            resolveWrapperSignature({
                name: bare.name,
                fnNode: bare.fnNode,
                jsdoc: parsePureformJsdoc(bareSource, bare.comment),
                explicitRule: undefined,
                touchesPureform: true,
            }),
        ).toBeUndefined();

        const targetedSource = `/** @pureform-ignore selection */\nexport function helper(componentName: string, selection?: object) {}`;
        const targeted = parseFirstDecl(targetedSource);
        const sig = resolveWrapperSignature({
            name: targeted.name,
            fnNode: targeted.fnNode,
            jsdoc: parsePureformJsdoc(targetedSource, targeted.comment),
            explicitRule: undefined,
            touchesPureform: true,
        });
        expect(sig?.params).toEqual({ 0: "component" });
    });

    it("enforces precedence: explicit rule > JSDoc > conventions", () => {
        const source = `/** @pureform-component name all */\nexport function helper(name: string, selection?: object) {}`;
        const { fnNode, name, comment } = parseFirstDecl(source);
        const sig = resolveWrapperSignature({
            name,
            fnNode,
            jsdoc: parsePureformJsdoc(source, comment),
            explicitRule: {
                name: "helper",
                params: { 0: "token" },
                defaultSelection: "defaults",
            },
            touchesPureform: true,
        });
        expect(sig?.params).toEqual({ 0: "token", 1: "selection" });
        expect(sig?.defaultSelection).toBe("defaults");
    });
});

describe("extractStaticStrings", () => {
    const parseExpr = (expr: string): AstNode => {
        const parsed = parseSync("test.ts", `const x = ${expr};`, {
            sourceType: "module",
        });
        const decl = parsed.program.body[0] as unknown as {
            declarations: Array<{ init: AstNode }>;
        };
        return decl.declarations[0]!.init;
    };

    it("extracts literals, static templates, conditionals, and arrays", () => {
        expect(extractStaticStrings(parseExpr(`"button"`))).toEqual(["button"]);
        expect(extractStaticStrings(parseExpr("`card`"))).toEqual(["card"]);
        expect(
            extractStaticStrings(parseExpr(`cond ? "button" : "card"`)),
        ).toEqual(["button", "card"]);
        expect(
            extractStaticStrings(parseExpr(`["button", "card", "button"]`)),
        ).toEqual(["button", "card"]);
    });

    it("returns null for dynamic expressions", () => {
        expect(extractStaticStrings(parseExpr("dynamicName"))).toBeNull();
        expect(extractStaticStrings(parseExpr("`prefix-${x}`"))).toBeNull();
        expect(extractStaticStrings(parseExpr(`[...arr, "card"]`))).toBeNull();
        expect(
            extractStaticStrings(parseExpr(`cond ? "button" : other`)),
        ).toBeNull();
    });
});
