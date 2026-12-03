import { createAuthClient } from "better-auth/react";

// Gira nel browser: SITE_URL (variabile solo-server) lì non esiste e ripiegherebbe
// su localhost. Senza baseURL il client usa l'origine della pagina corrente, che è
// dove vive /api/auth.
export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;
