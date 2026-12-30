// Shared static prop-predicate evaluation for both built-in `COMPONENT_USAGE` conditional rules
// and library `pureform.usage.json` per-symbol `when` rules.

import type { UsagePropPredicate } from "@pureform/binding-core/usage";

export const ALL = "all" as const;
export type StaticValues = Set<string> | typeof ALL;

export interface JsxCallSite {
    /** Compound member part name when rendered as `<Comp.Part />`, or `undefined` for `<Comp />`. */
    readonly part?: string;
    /** Whether the JSX opening element has any `{...spread}` attribute. */
    readonly hasSpread: boolean;
    /** Static values collected per JSX prop name. Empty set means statically `undefined`/`null`. */
    readonly props: ReadonlyMap<string, StaticValues>;
    /** Prop names whose static value is provably boolean `false` on every branch. */
    readonly exactFalse?: ReadonlySet<string>;
    /** Prop names whose static value is provably JS-falsy (`false`, `0`, `""`, `null`, `undefined`) on every branch. */
    readonly exactFalsy?: ReadonlySet<string>;
}

type AstNode = Record<string, unknown>;

const unwrapAst = (node: AstNode): AstNode => {
    let cur = node;
    while (
        cur.type === "TSAsExpression" ||
        cur.type === "TSSatisfiesExpression" ||
        cur.type === "TSNonNullExpression" ||
        cur.type === "ParenthesizedExpression"
    ) {
        cur = cur.expression as AstNode;
    }
    return cur;
};

/** Returns true only if every static branch of `node` evaluates to boolean `false`. */
export const isDefinitelyFalse = (node: AstNode): boolean => {
    const inner = unwrapAst(node);
    switch (inner.type) {
        case "Literal":
            return inner.value === false;
        case "JSXExpressionContainer":
            return (inner.expression as AstNode).type === "JSXEmptyExpression"
                ? false
                : isDefinitelyFalse(inner.expression as AstNode);
        case "ConditionalExpression":
            return (
                isDefinitelyFalse(inner.consequent as AstNode) &&
                isDefinitelyFalse(inner.alternate as AstNode)
            );
        default:
            return false;
    }
};

/** Returns true only if every static branch of `node` evaluates to a JS-falsy primitive. */
export const isDefinitelyFalsy = (node: AstNode): boolean => {
    const inner = unwrapAst(node);
    switch (inner.type) {
        case "Literal":
            return (
                inner.value === false ||
                inner.value === 0 ||
                inner.value === null ||
                inner.value === ""
            );
        case "Identifier":
            return inner.name === "undefined";
        case "TemplateLiteral":
            return (
                (inner.expressions as AstNode[]).length === 0 &&
                ((inner.quasis as AstNode[])[0]!.value as { cooked: string })
                    .cooked === ""
            );
        case "JSXExpressionContainer":
            return (inner.expression as AstNode).type === "JSXEmptyExpression"
                ? true
                : isDefinitelyFalsy(inner.expression as AstNode);
        case "ConditionalExpression":
            return (
                isDefinitelyFalsy(inner.consequent as AstNode) &&
                isDefinitelyFalsy(inner.alternate as AstNode)
            );
        default:
            return false;
    }
};

const normalizeJsxTextWithTabMode = (
    value: string,
    replaceTabsWithSpace: boolean,
): string => {
    const lines = value.split(/\r\n|\n|\r/);
    let lastNonEmptyLine = 0;
    for (let i = 0; i < lines.length; i++) {
        if (/[^ \t]/.test(lines[i]!)) {
            lastNonEmptyLine = i;
        }
    }
    let out = "";
    for (let i = 0; i < lines.length; i++) {
        const isFirstLine = i === 0;
        const isLastLine = i === lines.length - 1;
        const isLastNonEmptyLine = i === lastNonEmptyLine;
        let trimmed = replaceTabsWithSpace
            ? lines[i]!.replace(/\t/g, " ")
            : lines[i]!;
        if (!isFirstLine) {
            trimmed = trimmed.replace(/^[ \t]+/, "");
        }
        if (!isLastLine) {
            trimmed = trimmed.replace(/[ \t]+$/, "");
        }
        if (trimmed) {
            if (!isLastNonEmptyLine) {
                trimmed += " ";
            }
            out += trimmed;
        }
    }
    return out;
};

/** Normalizes JSX text using Babel's whitespace rules (stripping leading whitespace on
 *  non-first lines, trailing whitespace on non-last lines, dropping empty lines, joining
 *  remaining lines with a single space, and replacing tabs with spaces while preserving
 *  single-line whitespace-only text). */
export const normalizeJsxText = (value: string): string =>
    normalizeJsxTextWithTabMode(value, true);

/** Returns all compiler-normalized JSX text candidates for `value`.
 *  Babel converts remaining tabs to spaces, whereas TypeScript preserves tabs inside
 *  JSX text; returning both candidates keeps equality predicates sound under either compiler. */
export const normalizeJsxTextCandidates = (value: string): Set<string> => {
    const babel = normalizeJsxTextWithTabMode(value, true);
    if (!value.includes("\t")) return new Set([babel]);
    const ts = normalizeJsxTextWithTabMode(value, false);
    return ts === babel ? new Set([babel]) : new Set([babel, ts]);
};

/** Evaluates a static `UsagePropPredicate` against a JSX call site.
 *  Always errs on the conservative side (`true`) for spreads and non-static expressions. */
export const evaluatePropPredicate = (
    predicate: UsagePropPredicate,
    site: JsxCallSite,
): boolean => {
    if (predicate.kind === "part") {
        return site.part === predicate.part;
    }
    if (site.hasSpread) return true;
    const val = site.props.get(predicate.prop);
    switch (predicate.kind) {
        case "present": {
            if (val === undefined) return false;
            if (val === ALL) return true;
            return val.size > 0;
        }
        case "truthy": {
            if (val === undefined) return false;
            if (site.exactFalsy?.has(predicate.prop)) return false;
            if (val === ALL) return true;
            return val.size > 0;
        }
        case "notFalse": {
            // Default-on props (such as `modal`) only apply on the root or ready-made element,
            // never on sibling compound parts like `<BottomSheet.Content />`.
            if (site.part !== undefined && site.part !== "Root") return false;
            if (site.exactFalse?.has(predicate.prop)) return false;
            return true;
        }
        case "equals": {
            if (val === undefined) return false;
            if (val === ALL) return true;
            return [...val].some((v) => predicate.values.includes(v));
        }
    }
};
