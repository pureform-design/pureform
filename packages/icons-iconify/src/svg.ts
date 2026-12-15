export interface IconifyIconData {
    /** Trusted inner SVG markup (compatible with `@iconify/types` and `@iconify-json/*`). */
    readonly body: string;
    readonly width?: number | undefined;
    readonly height?: number | undefined;
    readonly left?: number | undefined;
    readonly top?: number | undefined;
    readonly hFlip?: boolean | undefined;
    readonly vFlip?: boolean | undefined;
    readonly rotate?: number | undefined;
}

export interface IconifySvgOptions {
    readonly width?: number | string | undefined;
    readonly height?: number | string | undefined;
    readonly hFlip?: boolean | undefined;
    readonly vFlip?: boolean | undefined;
    readonly rotate?: number | undefined;
    /** Optional per-instance prefix used to namespace SVG `id` attributes and their references. */
    readonly idPrefix?: string | undefined;
}

export interface IconifySvgAttributes {
    readonly viewBox: string;
    readonly width: string;
    readonly height: string;
    readonly body: string;
}

function escapeAttr(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

/** Namespaces `id="..."` / `id='...'` attributes and their `url(#...)` / `href="#..."` /
 *  `href='#...'` references in an SVG body in a single pass per pattern so multiple inline icons
 *  in the same document do not collide, generated IDs are never rescanned, and `$` sequences are
 *  inserted literally. */
export function replaceSvgIds(body: string, prefix: string): string {
    if (!prefix) return body;
    const idMap = new Map<string, string>();
    for (const match of body.matchAll(/\bid\s*=\s*(["'])([^"']+)\1/g)) {
        const id = match[2];
        if (id && !idMap.has(id)) {
            idMap.set(id, `${prefix}-${id}`);
        }
    }
    if (idMap.size === 0) return body;
    return body
        .replace(
            /\bid(\s*=\s*)(["'])([^"']+)\2/g,
            (match, eq: string, quote: string, id: string) => {
                const next = idMap.get(id);
                return next !== undefined
                    ? `id${eq}${quote}${next}${quote}`
                    : match;
            },
        )
        .replace(
            /url\((\s*)(["']?)#([^"')\s]+)\2(\s*)\)/g,
            (
                match,
                before: string,
                quote: string,
                id: string,
                after: string,
            ) => {
                const next = idMap.get(id);
                return next !== undefined
                    ? `url(${before}${quote}#${next}${quote}${after})`
                    : match;
            },
        )
        .replace(
            /\b((?:xlink:)?href)(\s*=\s*)(["'])#([^"']+)\3/g,
            (match, attr: string, eq: string, quote: string, id: string) => {
                const next = idMap.get(id);
                return next !== undefined
                    ? `${attr}${eq}${quote}#${next}${quote}`
                    : match;
            },
        );
}

interface StageResult {
    readonly width: number;
    readonly height: number;
    readonly transforms: string[];
}

function applyTransformStage(
    width: number,
    height: number,
    hFlip: boolean,
    vFlip: boolean,
    rotate: number,
): StageResult {
    const rotation = ((rotate % 4) + 4) % 4;
    const transforms: string[] = [];

    if (rotation === 1) {
        transforms.push(`translate(${height} 0) rotate(90)`);
    } else if (rotation === 2) {
        transforms.push(`translate(${width} ${height}) rotate(180)`);
    } else if (rotation === 3) {
        transforms.push(`translate(0 ${width}) rotate(270)`);
    }

    if (hFlip && vFlip) {
        transforms.push(`translate(${width} ${height}) scale(-1 -1)`);
    } else if (hFlip) {
        transforms.push(`translate(${width} 0) scale(-1 1)`);
    } else if (vFlip) {
        transforms.push(`translate(0 ${height}) scale(1 -1)`);
    }

    const swapped = rotation === 1 || rotation === 3;
    return {
        width: swapped ? height : width,
        height: swapped ? width : height,
        transforms,
    };
}

/** Computes normalized SVG attributes and wrapped body for an `IconifyIconData` object.
 *  Applies intrinsic (`data`) transforms before caller (`options`) transforms and normalizes
 *  nonzero viewBox origins before transforming. `data.body` must be trusted SVG markup. */
export function buildIconifySvgAttributes(
    data: IconifyIconData,
    options?: IconifySvgOptions,
): IconifySvgAttributes {
    const left = data.left ?? 0;
    const top = data.top ?? 0;
    const width = data.width ?? 16;
    const height = data.height ?? 16;

    const stage1 = applyTransformStage(
        width,
        height,
        Boolean(data.hFlip),
        Boolean(data.vFlip),
        data.rotate ?? 0,
    );
    const stage2 = applyTransformStage(
        stage1.width,
        stage1.height,
        Boolean(options?.hFlip),
        Boolean(options?.vFlip),
        options?.rotate ?? 0,
    );

    // SVG applies transforms right-to-left: origin normalization first, then intrinsic, then caller.
    const transforms: string[] = [...stage2.transforms, ...stage1.transforms];
    const hasTransform = transforms.length > 0;

    if (hasTransform && (left !== 0 || top !== 0)) {
        transforms.push(`translate(${-left} ${-top})`);
    }

    const viewBox = hasTransform
        ? `0 0 ${stage2.width} ${stage2.height}`
        : `${left} ${top} ${width} ${height}`;

    const rawBody = options?.idPrefix
        ? replaceSvgIds(data.body, options.idPrefix)
        : data.body;

    const body = hasTransform
        ? `<g transform="${transforms.join(" ")}">${rawBody}</g>`
        : rawBody;

    return {
        viewBox,
        width: options?.width !== undefined ? String(options.width) : "1em",
        height: options?.height !== undefined ? String(options.height) : "1em",
        body,
    };
}

/** Builds a standalone `<svg>` markup string from an `IconifyIconData` object.
 *  `data.body` must be trusted SVG markup; escaping `<svg>` attributes does not sanitize it. */
export function buildIconifySvg(
    data: IconifyIconData,
    options?: IconifySvgOptions,
): string {
    const attrs = buildIconifySvgAttributes(data, options);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escapeAttr(attrs.viewBox)}" width="${escapeAttr(attrs.width)}" height="${escapeAttr(attrs.height)}">${attrs.body}</svg>`;
}
