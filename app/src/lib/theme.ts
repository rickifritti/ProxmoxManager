/** "dark" is the one with orange. "auto" follows the device. */
export const themes = ['auto', 'light', 'dark', 'green'] as const;
export type Theme = (typeof themes)[number];

/** The value comes from a cookie, so it can be anything. */
export const toTheme = (value: string | undefined): Theme => themes.find((theme) => theme === value) ?? 'auto';
