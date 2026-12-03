import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // L'indirizzo dell'API serve anche al browser (cambio orario, account): senza questo
  // il bundle client vedrebbe la variabile vuota e ripiegherebbe su localhost:8000.
  env: { API_BASE_URL: process.env.API_BASE_URL },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
