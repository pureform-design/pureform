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
        this.a = clamp(round2(a), 0, 1);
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
        switch (format) {
            case "hex":
                return `#${byteHex(r)}${byteHex(g)}${byteHex(b)}`;
            case "hexa":
                return `#${byteHex(r)}${byteHex(g)}${byteHex(b)}${byteHex(this.a * 255)}`;
            case "rgb":
                return `rgb(${r}, ${g}, ${b})`;
            case "rgba":
                return `rgba(${r}, ${g}, ${b}, ${this.a})`;
            case "hsl": {
                const [h, s, l] = hsbToHsl(this.h, this.s, this.b);
                return `hsl(${h}, ${s}%, ${l}%)`;
            }
            case "hsla": {
                const [h, s, l] = hsbToHsl(this.h, this.s, this.b);
                return `hsla(${h}, ${s}%, ${l}%, ${this.a})`;
            }
            case "hsb":
                return `hsb(${this.h}, ${this.s}%, ${this.b}%)`;
            case "hsba":
                return `hsba(${this.h}, ${this.s}%, ${this.b}%, ${this.a})`;
            case "css":
                return this.a < 1
                    ? `rgba(${r}, ${g}, ${b}, ${this.a})`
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

    throw new Error(`Invalid color string: ${input}`);
}
