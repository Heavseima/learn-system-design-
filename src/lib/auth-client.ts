import { createAuthClient } from "better-auth/react";

/**
 * Browser client for Better Auth. Same-origin, so no baseURL: requests go to
 * /api/auth on whatever host served the page, which keeps preview deploys
 * working. Only render code that calls this when accounts are enabled; the
 * server tells the client through the `enabled` prop on account components.
 */
export const authClient = createAuthClient();
