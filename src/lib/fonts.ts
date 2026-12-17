/** The interface and canvas labels share the stacks defined in globals.css. */
export const FONT_TITLE = "var(--font-title)";
export const FONT_BODY = "var(--studio-font)";
export const FONT_CJK_MONO = FONT_BODY;

// CanvasRenderingContext2D needs resolved font names, not CSS variables.
export function canvasFonts() {
  const root = getComputedStyle(document.documentElement);
  return {
    title: root.getPropertyValue("--font-title").trim(),
    body: root.getPropertyValue("--studio-font").trim(),
  };
}

export const fontClass = {
  title: "font-title",
  cjkMono: "font-cjk-mono",
} as const;
