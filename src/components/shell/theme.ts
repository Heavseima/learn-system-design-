/** Light is the default; dark follows the system setting until the reader chooses. */
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "loadbearing.theme";

/**
 * Inline boot script: sets data-theme on <html> before first paint from the
 * saved choice, else the system setting. Kept tiny and dependency free. With
 * scripting off the page stays on the light theme.
 */
export const themeBootScript = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;

/** The boot script's logic, for documents React renders on the client, where the inline script never runs. */
export function applySavedTheme() {
  if (document.documentElement.dataset.theme) return;
  let theme: string | null = null;
  try {
    theme = window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    // Storage blocked: fall through to the system setting.
  }
  if (theme !== "light" && theme !== "dark") theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
}
