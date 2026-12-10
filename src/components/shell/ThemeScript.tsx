"use client";

import { themeBootScript } from "./theme";

/**
 * The theme boot script as an inline <script>. On the server it is real
 * JavaScript and runs before first paint. When React renders the document on
 * the client instead (an error shell, such as a not-found page in development),
 * scripts never run and React warns about them, so it becomes inert text there;
 * ThemeToggle applies the saved theme in that case.
 */
export function ThemeScript() {
  return <script type={typeof window === "undefined" ? "text/javascript" : "text/plain"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeBootScript }} />;
}
