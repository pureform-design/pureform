// Convention-based and JSDoc-annotated grammar for Pureform's static usage scanner.
// Resolves wrapper function/component signatures from explicit `grammar.wrappers` rules,
// `@pureform-*` JSDoc tags (parsed with `comment-parser` behind a fast-path check), and
// default/configured parameter/prop naming conventions.

import type {
    UsageManifestGrammarBinding,
    UsageManifestGrammarSymbol,
    UsageManifestWrapper,
} from "@pureform/generate";
import { parse as parseJsdoc } from "comment-parser";

/** Grammar symbols that a wrapper parameter, JSX prop, or options-object key can bind to. */
export type GrammarSymbol = UsageManifestGrammarSymbol;

/** A grammar binding for a wrapper parameter, JSX prop, or options-object key. */
export type GrammarBinding = UsageManifestGrammarBinding;

/** Explicit wrapper signature rule (configured in `grammar.wrappers`). */
export interface WrapperRule {
    /** Wrapper function or component name (local or imported export name). */
    readonly name: string;
    /** Optional package specifier or relative path filter for imported wrappers. */
    readonly from?: string;
    /** Positional parameter bindings (0-based index). */
    readonly params?: Readonly<Record<number, GrammarBinding>>;
    /** JSX prop or options-object property bindings. */
    readonly props?: Readonly<Record<string, GrammarBinding>>;
    /** Positional argument index whose object literal holds `props` bindings. */
    readonly optionsArg?: number;
    /** Variant selection used when `component` is passed without `selection`/`variant`. */
    readonly defaultSelection?: "all" | "defaults";
    /** Components unconditionally kept whenever this wrapper is called. */
    readonly keep?: readonly string[];
    /** Token paths/globs kept whenever this wrapper is called. */
    readonly keepTokens?: readonly string[];
    /** Marks a wrapper that reads non-lookup registry metadata without looking up entries. */
    readonly safe?: boolean;
}

/** Configuration for convention-based and JSDoc-annotated wrapper scanning. */
export interface ScannerGrammarOptions {
    /** Enable default parameter/prop naming conventions. Default `true`. */
    readonly conventions?: boolean;
    /** Enable `@pureform-*` JSDoc annotations. Default `true`. */
    readonly jsdoc?: boolean;
    /** Additional or overridden conventional names per grammar symbol. */
    readonly names?: Partial<
        Readonly<Record<GrammarSymbol, readonly string[]>>
    >;
    /** Explicit wrapper rules by name (escape hatch for unannotated helpers). */
    readonly wrappers?: readonly WrapperRule[];
}

/** Default conventional parameter/prop/option-key names per grammar symbol. */
export const DEFAULT_GRAMMAR_NAMES: Readonly<
    Record<GrammarSymbol, readonly string[]>
> = {
    component: ["pfComponent", "componentName", "registryEntry"],
    selection: ["pfSelection", "variantSelection", "selection"],
    anatomy: ["pfAnatomy", "componentAnatomy", "anatomy"],
    indication: ["pfIndication", "indication"],
    defaults: ["pfDefaults", "providerDefaults"],
    token: ["pfToken", "tokenPath"],
    registry: ["pfRegistry", "registry"],
};

/** Bindings inside a wrapper's own body so bound parameters do not cause false bailouts. */
export interface WrapperBodyBindings {
    /** Local identifier name → grammar binding (from positional params or destructured props). */
    readonly locals: ReadonlyMap<string, GrammarBinding>;
    /** Parameter identifier name → (property name → grammar binding) for `opts.prop` paths. */
    readonly memberProps: ReadonlyMap<
        string,
        ReadonlyMap<string, GrammarBinding>
    >;
}

/** Resolved wrapper signature used during scanning and manifest emission. */
export interface WrapperSignature {
    readonly name: string;
    readonly params: Readonly<Record<number, GrammarBinding>>;
    readonly props: Readonly<Record<string, GrammarBinding>>;
    readonly optionsArg?: number;
    readonly defaultSelection?: "all" | "defaults";
    readonly keep: readonly string[];
    readonly keepTokens: readonly string[];
    readonly dynamicTokens: boolean;
    readonly safe: boolean;
    readonly opaque: boolean;
    readonly bodyBindings?: WrapperBodyBindings;
    readonly errors?: readonly string[];
}

/** Minimal AST node shape compatible with `oxc-parser` output. */
export type AstNode = {
    readonly type: string;
    readonly start?: number;
    readonly end?: number;
    readonly [key: string]: unknown;
};

/** Minimal comment shape compatible with `oxc-parser`'s `parsed.comments`. */
export interface SourceComment {
    readonly type: string;
    readonly value: string;
    readonly start: number;
    readonly end: number;
}

const GRAMMAR_SYMBOLS: readonly GrammarSymbol[] = [
    "component",
    "selection",
    "anatomy",
    "indication",
    "defaults",
    "token",
    "registry",
];

/** Returns effective conventional names map merged with `options.names`. */
export const resolveGrammarNames = (
    options?: ScannerGrammarOptions,
): Readonly<Record<GrammarSymbol, ReadonlySet<string>>> => {
    const out = {} as Record<GrammarSymbol, ReadonlySet<string>>;
    for (const symbol of GRAMMAR_SYMBOLS) {
        const list = options?.names?.[symbol] ?? DEFAULT_GRAMMAR_NAMES[symbol];
        out[symbol] = new Set(list);
    }
    return out;
};

/** Finds the leading JSDoc block comment (`/** ... *\/`) immediately preceding `targetStart`. */
export const findLeadingJsdoc = (
    source: string,
    comments: readonly SourceComment[],
    targetStart: number | undefined,
): SourceComment | undefined => {
    if (targetStart === undefined || comments.length === 0) return undefined;
    let cursor = targetStart;
    for (let i = comments.length - 1; i >= 0; i--) {
        const comment = comments[i]!;
        if (comment.end > cursor) continue;
        const between = source.slice(comment.end, cursor);
        if (between.trim() !== "") return undefined;
        if (comment.type === "Block" && comment.value.startsWith("*")) {
            return comment;
        }
        cursor = comment.start;
    }
    return undefined;
};

/** Parsed `@pureform-*` JSDoc annotations on a single declaration. */
export interface ParsedJsdocTags {
    readonly bindings: ReadonlyArray<{
        readonly target: string;
        readonly binding: GrammarBinding;
    }>;
    readonly defaultSelection?: "all" | "defaults";
    readonly keep: readonly string[];
    readonly keepTokens: readonly string[];
    readonly dynamicTokens: boolean;
    readonly safe: boolean;
    readonly opaque: boolean;
    readonly ignoreAll: boolean;
    readonly ignoreTargets: ReadonlySet<string>;
    readonly errors: readonly string[];
}

const TAG_TO_SYMBOL: Readonly<Record<string, GrammarSymbol>> = {
    "pureform-component": "component",
    "pureform-selection": "selection",
    "pureform-anatomy": "anatomy",
    "pureform-indication": "indication",
    "pureform-defaults": "defaults",
    "pureform-token": "token",
    "pureform-registry": "registry",
};

const tagArgs = (tag: {
    readonly name: string;
    readonly description: string;
}): string[] => {
    const tokens: string[] = [];
    if (tag.name.trim()) tokens.push(tag.name.trim());
    if (tag.description.trim()) {
        for (const part of tag.description.trim().split(/\s+/)) {
            if (part) tokens.push(part);
        }
    }
    return tokens;
};

/** Parses `@pureform-*` tags from a leading JSDoc comment. Returns `undefined` when the comment
 *  does not contain `@pureform` (fast-path: zero `comment-parser` overhead). */
export const parsePureformJsdoc = (
    source: string,
    comment: SourceComment | undefined,
): ParsedJsdocTags | undefined => {
    if (!comment || !comment.value.includes("@pureform")) return undefined;
    const raw = source.slice(comment.start, comment.end);
    const blocks = parseJsdoc(raw);
    const block = blocks[0];
    if (!block) return undefined;

    const bindings: Array<{ target: string; binding: GrammarBinding }> = [];
    let defaultSelection: "all" | "defaults" | undefined;
    const keep: string[] = [];
    const keepTokens: string[] = [];
    let dynamicTokens = false;
    let safe = false;
    let opaque = false;
    let ignoreAll = false;
    const ignoreTargets = new Set<string>();
    const errors: string[] = [];
    let sawPureformTag = false;

    for (const tag of block.tags) {
        if (!tag.tag.startsWith("pureform-")) continue;
        sawPureformTag = true;
        const args = tagArgs(tag);

        if (tag.tag in TAG_TO_SYMBOL) {
            const symbol = TAG_TO_SYMBOL[tag.tag]!;
            const target = args[0];
            if (!target) {
                errors.push(`@${tag.tag} requires a parameter or prop name`);
                continue;
            }
            if (symbol === "component" && args[1] !== undefined) {
                if (args[1] === "defaults" || args[1] === "all") {
                    defaultSelection = args[1];
                } else {
                    errors.push(
                        `@${tag.tag} mode must be "defaults" or "all" (got "${args[1]}")`,
                    );
                    continue;
                }
            }
            bindings.push({ target, binding: symbol });
            continue;
        }

        switch (tag.tag) {
            case "pureform-variant": {
                const target = args[0];
                const spec = args[1];
                if (!target || !spec) {
                    errors.push(
                        `@pureform-variant requires <paramOrProp> <[component.]group>`,
                    );
                    break;
                }
                const dot = spec.indexOf(".");
                if (dot === -1) {
                    bindings.push({
                        target,
                        binding: { kind: "variant", group: spec },
                    });
                } else {
                    const component = spec.slice(0, dot);
                    const group = spec.slice(dot + 1);
                    if (!component || !group || group.includes(".")) {
                        errors.push(
                            `@pureform-variant target "${spec}" must be <group> or <component>.<group>`,
                        );
                        break;
                    }
                    bindings.push({
                        target,
                        binding: { kind: "variant", component, group },
                    });
                }
                break;
            }
            case "pureform-keep": {
                if (args.length === 0) {
                    errors.push(
                        `@pureform-keep requires at least one component name`,
                    );
                    break;
                }
                keep.push(...args);
                break;
            }
            case "pureform-tokens": {
                if (args.length === 0) {
                    errors.push(
                        `@pureform-tokens requires token glob(s) or "dynamic"`,
                    );
                    break;
                }
                for (const arg of args) {
                    if (arg === "dynamic") dynamicTokens = true;
                    else keepTokens.push(arg);
                }
                break;
            }
            case "pureform-safe": {
                safe = true;
                break;
            }
            case "pureform-opaque": {
                opaque = true;
                break;
            }
            case "pureform-ignore": {
                if (args.length === 0) {
                    ignoreAll = true;
                } else {
                    for (const arg of args) ignoreTargets.add(arg);
                }
                break;
            }
            default: {
                errors.push(`unknown Pureform JSDoc tag @${tag.tag}`);
                break;
            }
        }
    }

    if (!sawPureformTag) return undefined;
    return {
        bindings,
        ...(defaultSelection !== undefined && { defaultSelection }),
        keep,
        keepTokens,
        dynamicTokens,
        safe,
        opaque,
        ignoreAll,
        ignoreTargets,
        errors,
    };
};

interface ParamInfo {
    readonly index: number;
    /** Positional identifier name, when param is an Identifier (or AssignmentPattern of one). */
    readonly name?: string;
    /** Destructured ObjectPattern properties: propKey → local variable name. */
    readonly objectProps?: ReadonlyMap<string, string>;
}

const propKeyName = (node: AstNode): string | undefined => {
    if (node.computed) return undefined;
    const key = node.key as AstNode | undefined;
    if (!key) return undefined;
    if (key.type === "Identifier") return key.name as string;
    if (key.type === "Literal") return String(key.value);
    return undefined;
};

const unwrapParam = (param: AstNode): AstNode =>
    param.type === "AssignmentPattern" ? (param.left as AstNode) : param;

const extractParams = (fnNode: AstNode): ParamInfo[] => {
    const rawParams = (fnNode.params as AstNode[] | undefined) ?? [];
    const out: ParamInfo[] = [];
    for (let index = 0; index < rawParams.length; index++) {
        const param = unwrapParam(rawParams[index]!);
        if (param.type === "Identifier") {
            out.push({ index, name: param.name as string });
        } else if (param.type === "ObjectPattern") {
            const props = new Map<string, string>();
            for (const prop of (param.properties as AstNode[]) ?? []) {
                if (prop.type !== "Property") continue;
                const key = propKeyName(prop);
                if (!key) continue;
                const value = unwrapParam(prop.value as AstNode);
                if (value.type === "Identifier") {
                    props.set(key, value.name as string);
                }
            }
            out.push({ index, objectProps: props });
        } else {
            out.push({ index });
        }
    }
    return out;
};

const matchConventionalSymbol = (
    name: string,
    names: Readonly<Record<GrammarSymbol, ReadonlySet<string>>>,
): GrammarSymbol | undefined => {
    for (const symbol of GRAMMAR_SYMBOLS) {
        if (names[symbol].has(name)) return symbol;
    }
    return undefined;
};

/** Resolves a function/component declaration into a `WrapperSignature`, or `undefined` when it is
 *  not a wrapper. Precedence: `explicitRule` > JSDoc `@pureform-*` > `@pureform-ignore` >
 *  naming conventions (conventions activate only when `touchesPureform` is true). */
export const resolveWrapperSignature = (input: {
    readonly name: string;
    readonly fnNode: AstNode;
    readonly jsdoc: ParsedJsdocTags | undefined;
    readonly explicitRule: WrapperRule | undefined;
    readonly touchesPureform: boolean;
    readonly options?: ScannerGrammarOptions;
}): WrapperSignature | undefined => {
    const { name, fnNode, jsdoc, explicitRule, touchesPureform, options } =
        input;
    const conventionsEnabled = options?.conventions !== false;
    const jsdocEnabled = options?.jsdoc !== false;
    const activeJsdoc = jsdocEnabled ? jsdoc : undefined;

    const paramInfos = extractParams(fnNode);
    const paramByName = new Map<string, ParamInfo>();
    const destructuredByKey = new Map<
        string,
        { readonly index: number; readonly local: string }
    >();
    for (const info of paramInfos) {
        if (info.name) paramByName.set(info.name, info);
        if (info.objectProps) {
            for (const [key, local] of info.objectProps) {
                destructuredByKey.set(key, { index: info.index, local });
            }
        }
    }

    const params: Record<number, GrammarBinding> = {};
    const props: Record<string, GrammarBinding> = {};
    let optionsArg: number | undefined;
    let defaultSelection: "all" | "defaults" | undefined;
    const keep = new Set<string>();
    const keepTokens = new Set<string>();
    let dynamicTokens = false;
    let safe = false;
    let opaque = false;
    const errors: string[] = [];

    const locals = new Map<string, GrammarBinding>();
    const memberProps = new Map<string, Map<string, GrammarBinding>>();

    const addMemberBinding = (
        paramName: string,
        propKey: string,
        binding: GrammarBinding,
    ) => {
        let map = memberProps.get(paramName);
        if (!map) {
            map = new Map();
            memberProps.set(paramName, map);
        }
        map.set(propKey, binding);
    };

    // 1. Naming conventions (lowest precedence; only when body touches Pureform and not ignored).
    if (conventionsEnabled && touchesPureform && !activeJsdoc?.ignoreAll) {
        const names = resolveGrammarNames(options);
        const ignored = activeJsdoc?.ignoreTargets ?? new Set<string>();

        const candidateParams: Array<{
            index: number;
            local: string;
            symbol: GrammarSymbol;
        }> = [];
        const candidateProps: Array<{
            index: number;
            key: string;
            local: string;
            symbol: GrammarSymbol;
        }> = [];

        for (const info of paramInfos) {
            if (info.name && !ignored.has(info.name)) {
                const symbol = matchConventionalSymbol(info.name, names);
                if (symbol) {
                    candidateParams.push({
                        index: info.index,
                        local: info.name,
                        symbol,
                    });
                }
            }
            if (info.objectProps) {
                for (const [key, local] of info.objectProps) {
                    if (ignored.has(key) || ignored.has(local)) continue;
                    const symbol = matchConventionalSymbol(key, names);
                    if (symbol) {
                        candidateProps.push({
                            index: info.index,
                            key,
                            local,
                            symbol,
                        });
                    }
                }
            }
        }

        // `selection` activates only when paired with `component` or `anatomy`.
        const hasComponentOrAnatomy =
            candidateParams.some(
                (c) => c.symbol === "component" || c.symbol === "anatomy",
            ) ||
            candidateProps.some(
                (c) => c.symbol === "component" || c.symbol === "anatomy",
            ) ||
            (activeJsdoc?.bindings.some(
                (b) => b.binding === "component" || b.binding === "anatomy",
            ) ??
                false) ||
            Object.values(explicitRule?.params ?? {}).some(
                (b) => b === "component" || b === "anatomy",
            ) ||
            Object.values(explicitRule?.props ?? {}).some(
                (b) => b === "component" || b === "anatomy",
            );

        for (const c of candidateParams) {
            if (c.symbol === "selection" && !hasComponentOrAnatomy) continue;
            params[c.index] = c.symbol;
            locals.set(c.local, c.symbol);
        }
        for (const c of candidateProps) {
            if (c.symbol === "selection" && !hasComponentOrAnatomy) continue;
            props[c.key] = c.symbol;
            if (optionsArg === undefined) optionsArg = c.index;
            locals.set(c.local, c.symbol);
        }
    }

    // 2. Explicit JSDoc annotations (override conventions).
    if (activeJsdoc) {
        errors.push(...activeJsdoc.errors);
        if (activeJsdoc.defaultSelection !== undefined) {
            defaultSelection = activeJsdoc.defaultSelection;
        }
        for (const c of activeJsdoc.keep) keep.add(c);
        for (const t of activeJsdoc.keepTokens) keepTokens.add(t);
        if (activeJsdoc.dynamicTokens) dynamicTokens = true;
        if (activeJsdoc.safe) safe = true;
        if (activeJsdoc.opaque) opaque = true;

        for (const { target, binding } of activeJsdoc.bindings) {
            const dot = target.indexOf(".");
            if (dot !== -1) {
                const rootName = target.slice(0, dot);
                const propKey = target.slice(dot + 1);
                const paramInfo = paramByName.get(rootName);
                if (!paramInfo || !propKey || propKey.includes(".")) {
                    errors.push(
                        `JSDoc target "${target}" does not match a parameter of ${name}`,
                    );
                    continue;
                }
                props[propKey] = binding;
                optionsArg = paramInfo.index;
                addMemberBinding(rootName, propKey, binding);
            } else {
                const paramInfo = paramByName.get(target);
                if (paramInfo) {
                    params[paramInfo.index] = binding;
                    locals.set(target, binding);
                } else {
                    const destructured = destructuredByKey.get(target);
                    if (destructured) {
                        props[target] = binding;
                        optionsArg = destructured.index;
                        locals.set(destructured.local, binding);
                    } else {
                        errors.push(
                            `JSDoc target "${target}" does not match any parameter or destructured prop of ${name}`,
                        );
                    }
                }
            }
        }
    }

    // 3. Explicit `grammar.wrappers` rule (highest precedence).
    if (explicitRule) {
        if (explicitRule.params) {
            for (const [idxStr, binding] of Object.entries(
                explicitRule.params,
            )) {
                const idx = Number(idxStr);
                params[idx] = binding;
                const info = paramInfos[idx];
                if (info?.name) locals.set(info.name, binding);
            }
        }
        if (explicitRule.props) {
            for (const [key, binding] of Object.entries(explicitRule.props)) {
                props[key] = binding;
                const destructured = destructuredByKey.get(key);
                if (destructured) {
                    locals.set(destructured.local, binding);
                    if (optionsArg === undefined) {
                        optionsArg = destructured.index;
                    }
                } else {
                    const optIdx = explicitRule.optionsArg ?? 0;
                    const optParam = paramInfos[optIdx];
                    if (optParam?.name) {
                        addMemberBinding(optParam.name, key, binding);
                    }
                }
            }
        }
        if (explicitRule.optionsArg !== undefined) {
            optionsArg = explicitRule.optionsArg;
        }
        if (explicitRule.defaultSelection !== undefined) {
            defaultSelection = explicitRule.defaultSelection;
        }
        for (const c of explicitRule.keep ?? []) keep.add(c);
        for (const t of explicitRule.keepTokens ?? []) keepTokens.add(t);
        if (explicitRule.safe !== undefined) safe = explicitRule.safe;
    }

    const hasAny =
        Object.keys(params).length > 0 ||
        Object.keys(props).length > 0 ||
        keep.size > 0 ||
        keepTokens.size > 0 ||
        dynamicTokens ||
        safe ||
        opaque ||
        errors.length > 0;

    if (!hasAny) return undefined;

    return {
        name,
        params,
        props,
        ...(optionsArg !== undefined && { optionsArg }),
        ...(defaultSelection !== undefined && { defaultSelection }),
        keep: [...keep].sort(),
        keepTokens: [...keepTokens].sort(),
        dynamicTokens,
        safe,
        opaque,
        bodyBindings: { locals, memberProps },
        ...(errors.length > 0 && { errors }),
    };
};

/** Converts an external `UsageManifestWrapper` entry into a `WrapperSignature`. */
export const manifestToWrapperSignature = (
    name: string,
    wrapper: UsageManifestWrapper,
): WrapperSignature => ({
    name,
    params: wrapper.params ?? {},
    props: wrapper.props ?? {},
    ...(wrapper.optionsArg !== undefined && { optionsArg: wrapper.optionsArg }),
    ...(wrapper.defaultSelection !== undefined && {
        defaultSelection: wrapper.defaultSelection,
    }),
    keep: wrapper.keep ?? [],
    keepTokens: wrapper.keepTokens ?? [],
    dynamicTokens: wrapper.dynamicTokens ?? false,
    safe: wrapper.safe ?? false,
    opaque: wrapper.opaque ?? false,
});

/** Converts a `WrapperRule` into a `WrapperSignature` (for imported/external wrappers). */
export const ruleToWrapperSignature = (
    rule: WrapperRule,
): WrapperSignature => ({
    name: rule.name,
    params: rule.params ?? {},
    props: rule.props ?? {},
    ...(rule.optionsArg !== undefined && { optionsArg: rule.optionsArg }),
    ...(rule.defaultSelection !== undefined && {
        defaultSelection: rule.defaultSelection,
    }),
    keep: rule.keep ?? [],
    keepTokens: rule.keepTokens ?? [],
    dynamicTokens: false,
    safe: rule.safe ?? false,
    opaque: false,
});

/** Serializes a `WrapperSignature` to `UsageManifestWrapper` for `pureform.usage.json`. */
export const wrapperSignatureToManifest = (
    sig: WrapperSignature,
): UsageManifestWrapper => ({
    ...(Object.keys(sig.params).length > 0 && { params: sig.params }),
    ...(Object.keys(sig.props).length > 0 && { props: sig.props }),
    ...(sig.optionsArg !== undefined && { optionsArg: sig.optionsArg }),
    ...(sig.defaultSelection !== undefined && {
        defaultSelection: sig.defaultSelection,
    }),
    ...(sig.keep.length > 0 && { keep: sig.keep }),
    ...(sig.keepTokens.length > 0 && { keepTokens: sig.keepTokens }),
    ...(sig.dynamicTokens && { dynamicTokens: true }),
    ...(sig.safe && { safe: true }),
    ...(sig.opaque && { opaque: true }),
});

const unwrapExpr = (node: AstNode): AstNode => {
    let current = node;
    while (
        [
            "ChainExpression",
            "ParenthesizedExpression",
            "TSAsExpression",
            "TSSatisfiesExpression",
            "TSNonNullExpression",
            "TSTypeAssertion",
        ].includes(current.type)
    ) {
        current = current.expression as AstNode;
    }
    return current;
};

/** Extracts statically known string literals from an expression: string literal, static template
 *  literal, conditional of static strings, or array literal of static strings. Returns `null`
 *  when the expression cannot be resolved statically. */
export const extractStaticStrings = (
    input: AstNode | null | undefined,
): readonly string[] | null => {
    if (!input) return null;
    const node = unwrapExpr(input);
    switch (node.type) {
        case "Literal":
            return typeof node.value === "string" ? [node.value] : null;
        case "TemplateLiteral": {
            const exprs = (node.expressions as AstNode[]) ?? [];
            if (exprs.length !== 0) return null;
            const quasi = (node.quasis as AstNode[])[0];
            const cooked = (quasi?.value as { cooked?: string } | undefined)
                ?.cooked;
            return typeof cooked === "string" ? [cooked] : null;
        }
        case "ConditionalExpression": {
            const a = extractStaticStrings(node.consequent as AstNode);
            const b = extractStaticStrings(node.alternate as AstNode);
            if (!a || !b) return null;
            return [...new Set([...a, ...b])];
        }
        case "ArrayExpression": {
            const elements = (node.elements as (AstNode | null)[]) ?? [];
            const out: string[] = [];
            for (const el of elements) {
                if (!el || el.type === "SpreadElement") return null;
                const vals = extractStaticStrings(el);
                if (!vals) return null;
                out.push(...vals);
            }
            return [...new Set(out)];
        }
        case "JSXExpressionContainer":
            return extractStaticStrings(node.expression as AstNode);
        default:
            return null;
    }
};

/** Matches a `WrapperRule` against a local or imported wrapper name and optional module source. */
export const findMatchingWrapperRule = (
    rules: readonly WrapperRule[] | undefined,
    name: string,
    from?: string,
): WrapperRule | undefined => {
    if (!rules || rules.length === 0) return undefined;
    // Prefer a rule with matching `from` over a wildcard rule.
    if (from !== undefined) {
        const exact = rules.find((r) => r.name === name && r.from === from);
        if (exact) return exact;
    }
    return rules.find((r) => r.name === name && r.from === undefined);
};
