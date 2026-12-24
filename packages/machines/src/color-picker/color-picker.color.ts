export type ColorFormat = "rgba" | "hsla" | "hsba";

export type ColorChannel =
    | "hue"
    | "saturation"
    | "brightness"
    | "lightness"
    | "red"
    | "green"
    | "blue"
    | "alpha";

export type ColorStringFormat =
    | "hex"
    | "hexa"
    | "rgb"
    | "rgba"
    | "hsl"
    | "hsla"
    | "hsb"
    | "hsba"
    | "css";

export interface ColorChannelRange {
    readonly minValue: number;
    readonly maxValue: number;
    readonly step: number;
    readonly pageSize: number;
}

const clamp = (value: number, min: number, max: number): number =>
    Math.min(max, Math.max(min, value));

const round2 = (value: number): number => Math.round(value * 100) / 100;

const formatAlpha = (value: number): number =>
    Math.round(value * 10000) / 10000;

const NAMED_COLORS: Readonly<Record<string, string>> = {
    aliceblue: "#f0f8ff",
    antiquewhite: "#faebd7",
    aqua: "#00ffff",
    aquamarine: "#7fffd4",
    azure: "#f0ffff",
    beige: "#f5f5dc",
    bisque: "#ffe4c4",
    black: "#000000",
    blanchedalmond: "#ffebcd",
    blue: "#0000ff",
    blueviolet: "#8a2be2",
    brown: "#a52a2a",
    burlywood: "#deb887",
    cadetblue: "#5f9ea0",
    chartreuse: "#7fff00",
    chocolate: "#d2691e",
    coral: "#ff7f50",
    cornflowerblue: "#6495ed",
    cornsilk: "#fff8dc",
    crimson: "#dc143c",
    cyan: "#00ffff",
    darkblue: "#00008b",
    darkcyan: "#008b8b",
    darkgoldenrod: "#b8860b",
    darkgray: "#a9a9a9",
    darkgreen: "#006400",
    darkgrey: "#a9a9a9",
    darkkhaki: "#bdb76b",
    darkmagenta: "#8b008b",
    darkolivegreen: "#556b2f",
    darkorange: "#ff8c00",
    darkorchid: "#9932cc",
    darkred: "#8b0000",
    darksalmon: "#e9967a",
    darkseagreen: "#8fbc8f",
    darkslateblue: "#483d8b",
    darkslategray: "#2f4f4f",
    darkslategrey: "#2f4f4f",
    darkturquoise: "#00ced1",
    darkviolet: "#9400d3",
    deeppink: "#ff1493",
    deepskyblue: "#00bfff",
    dimgray: "#696969",
    dimgrey: "#696969",
    dodgerblue: "#1e90ff",
    firebrick: "#b22222",
    floralwhite: "#fffaf0",
    forestgreen: "#228b22",
    fuchsia: "#ff00ff",
    gainsboro: "#dcdcdc",
    ghostwhite: "#f8f8ff",
    gold: "#ffd700",
    goldenrod: "#daa520",
    gray: "#808080",
    green: "#008000",
    greenyellow: "#adff2f",
    grey: "#808080",
    honeydew: "#f0fff0",
    hotpink: "#ff69b4",
    indianred: "#cd5c5c",
    indigo: "#4b0082",
    ivory: "#fffff0",
    khaki: "#f0e68c",
    lavender: "#e6e6fa",
    lavenderblush: "#fff0f5",
    lawngreen: "#7cfc00",
    lemonchiffon: "#fffacd",
    lightblue: "#add8e6",
    lightcoral: "#f08080",
    lightcyan: "#e0ffff",
    lightgoldenrodyellow: "#fafad2",
    lightgray: "#d3d3d3",
    lightgreen: "#90ee90",
    lightgrey: "#d3d3d3",
    lightpink: "#ffb6c1",
    lightsalmon: "#ffa07a",
    lightseagreen: "#20b2aa",
    lightskyblue: "#87cefa",
    lightslategray: "#778899",
    lightslategrey: "#778899",
    lightsteelblue: "#b0c4de",
    lightyellow: "#ffffe0",
    lime: "#00ff00",
    limegreen: "#32cd32",
    linen: "#faf0e6",
    magenta: "#ff00ff",
    maroon: "#800000",
    mediumaquamarine: "#66cdaa",
    mediumblue: "#0000cd",
    mediumorchid: "#ba55d3",
    mediumpurple: "#9370db",
    mediumseagreen: "#3cb371",
    mediumslateblue: "#7b68ee",
    mediumspringgreen: "#00fa9a",
    mediumturquoise: "#48d1cc",
    mediumvioletred: "#c71585",
    midnightblue: "#191970",
    mintcream: "#f5fffa",
    mistyrose: "#ffe4e1",
    moccasin: "#ffe4b5",
    navajowhite: "#ffdead",
    navy: "#000080",
    oldlace: "#fdf5e6",
    olive: "#808000",
    olivedrab: "#6b8e23",
    orange: "#ffa500",
    orangered: "#ff4500",
    orchid: "#da70d6",
    palegoldenrod: "#eee8aa",
    palegreen: "#98fb98",
    paleturquoise: "#afeeee",
    palevioletred: "#db7093",
    papayawhip: "#ffefd5",
    peachpuff: "#ffdab9",
    peru: "#cd853f",
    pink: "#ffc0cb",
    plum: "#dda0dd",
    powderblue: "#b0e0e6",
    purple: "#800080",
    rebeccapurple: "#663399",
    red: "#ff0000",
    rosybrown: "#bc8f8f",
    royalblue: "#4169e1",
    saddlebrown: "#8b4513",
    salmon: "#fa8072",
    sandybrown: "#f4a460",
    seagreen: "#2e8b57",
    seashell: "#fff5ee",
    sienna: "#a0522d",
    silver: "#c0c0c0",
    skyblue: "#87ceeb",
    slateblue: "#6a5acd",
    slategray: "#708090",
    slategrey: "#708090",
    snow: "#fffafa",
    springgreen: "#00ff7f",
    steelblue: "#4682b4",
    tan: "#d2b48c",
    teal: "#008080",
    thistle: "#d8bfd8",
    tomato: "#ff6347",
    transparent: "#00000000",
    turquoise: "#40e0d0",
    violet: "#ee82ee",
    wheat: "#f5deb3",
    white: "#ffffff",
    whitesmoke: "#f5f5f5",
    yellow: "#ffff00",
    yellowgreen: "#9acd32",
};

function rgbToHsb(r: number, g: number, b: number): [number, number, number] {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;

    let h = 0;
    if (delta !== 0) {
        if (max === rn) {
            h = 60 * (((gn - bn) / delta) % 6);
        } else if (max === gn) {
            h = 60 * ((bn - rn) / delta + 2);
        } else {
            h = 60 * ((rn - gn) / delta + 4);
        }
    }
    if (h < 0) h += 360;
    const s = max === 0 ? 0 : (delta / max) * 100;
    const v = max * 100;
    return [round2(h), round2(s), round2(v)];
}

function hsbToRgb(h: number, s: number, v: number): [number, number, number] {
    const hn = ((h % 360) + 360) % 360;
    const sn = clamp(s, 0, 100) / 100;
    const vn = clamp(v, 0, 100) / 100;
    const c = vn * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = vn - c;

    let r1 = 0;
    let g1 = 0;
    let b1 = 0;
    if (hn < 60) [r1, g1, b1] = [c, x, 0];
    else if (hn < 120) [r1, g1, b1] = [x, c, 0];
    else if (hn < 180) [r1, g1, b1] = [0, c, x];
    else if (hn < 240) [r1, g1, b1] = [0, x, c];
    else if (hn < 300) [r1, g1, b1] = [x, 0, c];
    else [r1, g1, b1] = [c, 0, x];

    return [
        Math.round((r1 + m) * 255),
        Math.round((g1 + m) * 255),
        Math.round((b1 + m) * 255),
    ];
}

function hslToHsb(h: number, s: number, l: number): [number, number, number] {
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;
    const v = ln + sn * Math.min(ln, 1 - ln);
    const sv = v === 0 ? 0 : 2 * (1 - ln / v);
    return [round2(((h % 360) + 360) % 360), round2(sv * 100), round2(v * 100)];
}

function hsbToHsl(h: number, s: number, v: number): [number, number, number] {
    const sn = clamp(s, 0, 100) / 100;
    const vn = clamp(v, 0, 100) / 100;
    const l = vn * (1 - sn / 2);
    const sl = l === 0 || l === 1 ? 0 : (vn - l) / Math.min(l, 1 - l);
    return [round2(((h % 360) + 360) % 360), round2(sl * 100), round2(l * 100)];
}

const byteHex = (n: number): string =>
    clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");

export class Color {
    readonly format: ColorFormat;
    private readonly h: number;
    private readonly s: number;
    private readonly b: number;
    private readonly a: number;

    constructor(
        h: number,
        s: number,
        b: number,
        a: number,
        format: ColorFormat = "hsba",
    ) {
        this.h = clamp(h, 0, 360);
        this.s = clamp(s, 0, 100);
        this.b = clamp(b, 0, 100);
        this.a = clamp(a, 0, 1);
        this.format = format;
    }

    toFormat(format: ColorFormat): Color {
        if (format === this.format) return this;
        return new Color(this.h, this.s, this.b, this.a, format);
    }

    getChannelValue(channel: ColorChannel): number {
        switch (channel) {
            case "hue":
                return this.h;
            case "saturation":
                return this.format === "hsla"
                    ? hsbToHsl(this.h, this.s, this.b)[1]
                    : this.s;
            case "brightness":
                return this.b;
            case "lightness":
                return hsbToHsl(this.h, this.s, this.b)[2];
            case "alpha":
                return this.a;
            case "red":
                return hsbToRgb(this.h, this.s, this.b)[0];
            case "green":
                return hsbToRgb(this.h, this.s, this.b)[1];
            case "blue":
                return hsbToRgb(this.h, this.s, this.b)[2];
        }
    }

    withChannelValue(channel: ColorChannel, value: number): Color {
        switch (channel) {
            case "hue":
                return new Color(
                    clamp(value, 0, 360),
                    this.s,
                    this.b,
                    this.a,
                    this.format,
                );
            case "saturation": {
                if (this.format === "hsla") {
                    const [, , l] = hsbToHsl(this.h, this.s, this.b);
                    const [nh, ns, nb] = hslToHsb(
                        this.h,
                        clamp(value, 0, 100),
                        l,
                    );
                    return new Color(nh, ns, nb, this.a, this.format);
                }
                return new Color(
                    this.h,
                    clamp(value, 0, 100),
                    this.b,
                    this.a,
                    this.format,
                );
            }
            case "brightness":
                return new Color(
                    this.h,
                    this.s,
                    clamp(value, 0, 100),
                    this.a,
                    this.format,
                );
            case "lightness": {
                const [, sl] = hsbToHsl(this.h, this.s, this.b);
                const [nh, ns, nb] = hslToHsb(this.h, sl, clamp(value, 0, 100));
                return new Color(nh, ns, nb, this.a, this.format);
            }
            case "alpha":
                return new Color(
                    this.h,
                    this.s,
                    this.b,
                    clamp(value, 0, 1),
                    this.format,
                );
            case "red":
            case "green":
            case "blue": {
                const [r, g, bl] = hsbToRgb(this.h, this.s, this.b);
                const nextR = channel === "red" ? clamp(value, 0, 255) : r;
                const nextG = channel === "green" ? clamp(value, 0, 255) : g;
                const nextB = channel === "blue" ? clamp(value, 0, 255) : bl;
                const [nh, ns, nb] = rgbToHsb(nextR, nextG, nextB);
                return new Color(nh, ns, nb, this.a, this.format);
            }
        }
    }

    getChannelRange(channel: ColorChannel): ColorChannelRange {
        switch (channel) {
            case "hue":
                return { minValue: 0, maxValue: 360, step: 1, pageSize: 15 };
            case "alpha":
                return { minValue: 0, maxValue: 1, step: 0.01, pageSize: 0.1 };
            case "red":
            case "green":
            case "blue":
                return { minValue: 0, maxValue: 255, step: 1, pageSize: 17 };
            default:
                return { minValue: 0, maxValue: 100, step: 1, pageSize: 10 };
        }
    }

    toString(format: ColorStringFormat = "css"): string {
        const [r, g, b] = hsbToRgb(this.h, this.s, this.b);
        const alpha = formatAlpha(this.a);
        switch (format) {
            case "hex":
                return `#${byteHex(r)}${byteHex(g)}${byteHex(b)}`;
            case "hexa":
                return `#${byteHex(r)}${byteHex(g)}${byteHex(b)}${byteHex(this.a * 255)}`;
            case "rgb":
                return `rgb(${r}, ${g}, ${b})`;
            case "rgba":
                return `rgba(${r}, ${g}, ${b}, ${alpha})`;
            case "hsl": {
                const [h, s, l] = hsbToHsl(this.h, this.s, this.b);
                return `hsl(${h}, ${s}%, ${l}%)`;
            }
            case "hsla": {
                const [h, s, l] = hsbToHsl(this.h, this.s, this.b);
                return `hsla(${h}, ${s}%, ${l}%, ${alpha})`;
            }
            case "hsb":
                return `hsb(${this.h}, ${this.s}%, ${this.b}%)`;
            case "hsba":
                return `hsba(${this.h}, ${this.s}%, ${this.b}%, ${alpha})`;
            case "css":
                return this.a < 1
                    ? `rgba(${r}, ${g}, ${b}, ${alpha})`
                    : `rgb(${r}, ${g}, ${b})`;
        }
    }

    isEqual(other: Color): boolean {
        return (
            this.toString("hexa").toLowerCase() ===
            other.toString("hexa").toLowerCase()
        );
    }
}

export function parse(input: string): Color {
    const trimmed = input.trim();

    if (trimmed.startsWith("#")) {
        const hex = trimmed.slice(1);
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 1;
        if (hex.length === 3 || hex.length === 4) {
            r = Number.parseInt(hex[0]! + hex[0]!, 16);
            g = Number.parseInt(hex[1]! + hex[1]!, 16);
            b = Number.parseInt(hex[2]! + hex[2]!, 16);
            if (hex.length === 4) {
                a = Number.parseInt(hex[3]! + hex[3]!, 16) / 255;
            }
        } else if (hex.length === 6 || hex.length === 8) {
            r = Number.parseInt(hex.slice(0, 2), 16);
            g = Number.parseInt(hex.slice(2, 4), 16);
            b = Number.parseInt(hex.slice(4, 6), 16);
            if (hex.length === 8) {
                a = Number.parseInt(hex.slice(6, 8), 16) / 255;
            }
        } else {
            throw new Error(`Invalid hex color: ${input}`);
        }
        if ([r, g, b, a].some((n) => Number.isNaN(n))) {
            throw new Error(`Invalid hex color: ${input}`);
        }
        const [h, s, v] = rgbToHsb(r, g, b);
        return new Color(h, s, v, a, "hsba");
    }

    const fnMatch = /^(rgba?|hsla?|hsba?)\(([^)]+)\)$/i.exec(trimmed);
    if (fnMatch) {
        const kind = fnMatch[1]!.toLowerCase();
        const parts = fnMatch[2]!
            .replace(/\//g, " ")
            .split(/[\s,]+/)
            .filter(Boolean);
        const parseNum = (raw: string, pctScale = 1): number => {
            if (raw.endsWith("%")) {
                return (Number.parseFloat(raw.slice(0, -1)) / 100) * pctScale;
            }
            return Number.parseFloat(raw);
        };
        const a = parts[3] !== undefined ? parseNum(parts[3], 1) : 1;

        if (kind === "rgb" || kind === "rgba") {
            const r = parseNum(parts[0] ?? "0", 255);
            const g = parseNum(parts[1] ?? "0", 255);
            const b = parseNum(parts[2] ?? "0", 255);
            const [h, s, v] = rgbToHsb(r, g, b);
            return new Color(h, s, v, a, "rgba");
        }
        if (kind === "hsl" || kind === "hsla") {
            const h = Number.parseFloat(parts[0] ?? "0");
            const s = Number.parseFloat((parts[1] ?? "0").replace("%", ""));
            const l = Number.parseFloat((parts[2] ?? "0").replace("%", ""));
            const [nh, ns, nb] = hslToHsb(h, s, l);
            return new Color(nh, ns, nb, a, "hsla");
        }
        if (kind === "hsb" || kind === "hsba") {
            const h = Number.parseFloat(parts[0] ?? "0");
            const s = Number.parseFloat((parts[1] ?? "0").replace("%", ""));
            const v = Number.parseFloat((parts[2] ?? "0").replace("%", ""));
            return new Color(h, s, v, a, "hsba");
        }
    }

    const lower = trimmed.toLowerCase();
    if (Object.hasOwn(NAMED_COLORS, lower)) {
        return parse(NAMED_COLORS[lower]!);
    }

    throw new Error(`Invalid color string: ${input}`);
}
