import { I18nManager } from "react-native";

/** Resolve the effective layout direction for mapping logical vs physical corner radii,
 *  matching React Native and React Native Web (`style.direction` then `I18nManager.isRTL`). */
export const resolveLayoutRtl = (
    style?: Readonly<Record<string, unknown>>,
): boolean => {
    if (style?.direction === "rtl") return true;
    if (style?.direction === "ltr") return false;
    return Boolean(I18nManager.isRTL);
};
