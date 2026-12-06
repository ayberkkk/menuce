import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Tenant izolasyonu: ham Prisma istemcisine ve RLS'i atlayan withSystem'e
// yalnızca izin verilen yerler erişebilir. Geri kalan her kod withTenant kullanır.
const RAW_CLIENT = {
  group: ["@/server/db/client", "**/server/db/client", "@/generated/prisma/client", "**/generated/prisma/client"],
  message: "Veriye withTenant (src/server/db/tenant.ts) üzerinden erişin. Tipler için @/generated/prisma/* alt yollarını kullanın.",
  allowTypeImports: true,
};
const SYSTEM_DB = {
  group: ["@/server/db/system", "**/server/db/system"],
  message:
    "withSystem RLS'i atlar; yalnızca src/server/auth, src/server/services/platform ve src/server/services/public içinde kullanılabilir.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/server/db/**",
      "src/server/auth/**",
      "src/server/services/platform/**",
      "src/server/services/public/**",
      "src/generated/**",
    ],
    rules: {
      "@typescript-eslint/no-restricted-imports": ["error", { patterns: [RAW_CLIENT, SYSTEM_DB] }],
    },
  },
  {
    files: ["src/server/auth/**", "src/server/services/platform/**", "src/server/services/public/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": ["error", { patterns: [RAW_CLIENT] }],
    },
  },
  globalIgnores([".next/**", ".next-e2e/**", "playwright-report/**", "test-results/**", "out/**", "build/**", "next-env.d.ts", "src/generated/**"]),
]);

export default eslintConfig;
