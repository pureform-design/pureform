export interface IconifyIconData {
    /** Inner SVG markup (compatible with `@iconify/types` and `@iconify-json/*`). */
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

/** Computes normalized SVG attributes and wrapped body for an `IconifyIconData` object. */
export function buildIconifySvgAttributes(
    data: IconifyIconData,
    options?: IconifySvgOptions,
): IconifySvgAttributes {
    const left = data.left ?? 0;
    const top = data.top ?? 0;
    const width = data.width ?? 16;
    const height = data.height ?? 16;

    const hFlip = Boolean(data.hFlip) !== Boolean(options?.hFlip);
    const vFlip = Boolean(data.vFlip) !== Boolean(options?.vFlip);
    const rotation =
        ((((data.rotate ?? 0) + (options?.rotate ?? 0)) % 4) + 4) % 4;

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

    const viewBox =
        rotation === 1 || rotation === 3
            ? `${top} ${left} ${height} ${width}`
            : `${left} ${top} ${width} ${height}`;

    const body =
        transforms.length > 0
            ? `<g transform="${transforms.join(" ")}">${data.body}</g>`
            : data.body;

    return {
        viewBox,
        width: options?.width !== undefined ? String(options.width) : "1em",
        height: options?.height !== undefined ? String(options.height) : "1em",
        body,
    };
}

/** Builds a standalone `<svg>` markup string from an `IconifyIconData` object. */
export function buildIconifySvg(
    data: IconifyIconData,
    options?: IconifySvgOptions,
): string {
    const attrs = buildIconifySvgAttributes(data, options);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escapeAttr(attrs.viewBox)}" width="${escapeAttr(attrs.width)}" height="${escapeAttr(attrs.height)}">${attrs.body}</svg>`;
}
