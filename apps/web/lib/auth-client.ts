import { createAuthClient } from "better-auth/react";

import { SITE_URL } from "@/lib/site";

export const authClient = createAuthClient({
  baseURL: SITE_URL,
});

export const { signIn, signUp, signOut, useSession } = authClient;
