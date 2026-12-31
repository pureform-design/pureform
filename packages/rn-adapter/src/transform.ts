// Compose CSS individual transform properties (`translate`, `rotate`, `scale`) into React
// Native's `transform` array in CSS Transforms Level 2 order:
//   translate -> rotate -> scale -> transform.

import { ROTATE, SCALE, TRANSLATE } from "./values";
import type { Value } from "./values";

type TransformOp = Record<string, Value>;

const parseLength = (token: string): number | string | undefined => {
    if (token.endsWith("%")) {
        const n = Number.parseFloat(token);
        return Number.isFinite(n) ? token : undefined;
    }
    if (token.endsWith("px")) {
        const n = Number.parseFloat(token);
        return Number.isFinite(n) ? n : undefined;
    }
    if (token.endsWith("rem") || token.endsWith("em")) {
        const n = Number.parseFloat(token);
        return Number.isFinite(n) ? n * 16 : undefined;
    }
    const n = Number(token);
    return Number.isFinite(n) ? n : undefined;
};

const parseAngle = (token: string): string | undefined => {
    if (token.endsWith("turn")) {
        const turns = Number.parseFloat(token);
        return Number.isFinite(turns) ? `${turns * 360}deg` : undefined;
    }
    if (token.endsWith("grad")) {
        const grads = Number.parseFloat(token);
        return Number.isFinite(grads) ? `${grads * 0.9}deg` : undefined;
    }
    if (token.endsWith("deg") || token.endsWith("rad")) {
        const n = Number.parseFloat(token);
        const unit = token.endsWith("deg") ? "deg" : "rad";
        return Number.isFinite(n) ? `${n}${unit}` : undefined;
    }
    const n = Number(token);
    return Number.isFinite(n) ? `${n}deg` : undefined;
};

const parseScaleFactor = (token: string): number | undefined => {
    if (token.endsWith("%")) {
        const n = Number.parseFloat(token);
        return Number.isFinite(n) ? n / 100 : undefined;
    }
    const n = Number(token);
    return Number.isFinite(n) ? n : undefined;
};

const translateOps = (value: Value): TransformOp[] => {
    if (value === "none") return [];
    if (typeof value === "number") {
        return [{ translateX: value }, { translateY: 0 }];
    }
    if (typeof value !== "string") {
        return [{ translateX: value }, { translateY: 0 }];
    }
    const parts = value.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return [];
    const x = parseLength(parts[0]!);
    if (x === undefined) return [];
    const y = parts.length >= 2 ? parseLength(parts[1]!) : 0;
    if (y === undefined) return [];
    return [{ translateX: x }, { translateY: y }];
};

const ROTATE_AXES: Record<string, string> = {
    x: "rotateX",
    y: "rotateY",
    z: "rotateZ",
};

const rotateOps = (value: Value): TransformOp[] => {
    if (value === "none") return [];
    if (typeof value === "number") return [{ rotate: `${value}deg` }];
    if (typeof value !== "string") return [{ rotate: value }];
    const parts = value.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return [];
    if (parts.length === 1) {
        const angle = parseAngle(parts[0]!);
        return angle === undefined ? [] : [{ rotate: angle }];
    }
    if (parts.length === 2) {
        const axis = ROTATE_AXES[parts[0]!.toLowerCase()];
        const angle = axis ? parseAngle(parts[1]!) : undefined;
        return axis && angle !== undefined ? [{ [axis]: angle }] : [];
    }
    return [];
};

const scaleOps = (value: Value): TransformOp[] => {
    if (value === "none") return [];
    if (typeof value === "number") return [{ scale: value }];
    if (typeof value !== "string") return [{ scale: value }];
    const parts = value.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return [];
    const x = parseScaleFactor(parts[0]!);
    if (x === undefined) return [];
    if (parts.length === 1) return [{ scale: x }];
    const y = parseScaleFactor(parts[1]!);
    return y === undefined ? [{ scale: x }] : [{ scaleX: x }, { scaleY: y }];
};

/** Fold `TRANSLATE`, `ROTATE`, and `SCALE` sentinel entries into `style.transform` in CSS spec
 *  order (`translate`, `rotate`, `scale`, then `transform`) and remove the sentinel keys. */
export const composeIndividualTransforms = (
    style: Record<string, unknown>,
): void => {
    const t = style[TRANSLATE] as Value | undefined;
    const r = style[ROTATE] as Value | undefined;
    const s = style[SCALE] as Value | undefined;
    delete style[TRANSLATE];
    delete style[ROTATE];
    delete style[SCALE];
    if (t === undefined && r === undefined && s === undefined) return;

    const prefix: TransformOp[] = [
        ...(t !== undefined ? translateOps(t) : []),
        ...(r !== undefined ? rotateOps(r) : []),
        ...(s !== undefined ? scaleOps(s) : []),
    ];
    if (prefix.length === 0) return;

    const existing = Array.isArray(style.transform)
        ? (style.transform as TransformOp[])
        : [];
    style.transform = [...prefix, ...existing];
};
