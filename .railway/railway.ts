import { defineRailway, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "backend";
export default defineRailway(() => {
  // Built with Railpack. The build steps (Node 24, `pnpm --filter
  // @dtc/backend build`) live in railpack.json at the repository root.
  // Database migrations run in preDeploy, so start only starts the server.
  const backend = service("backend", {
    build: { buildCommand: "pnpm install --frozen-lockfile && pnpm --filter @dtc/backend build", buildEnvironment: "V3", builder: "RAILPACK" },
    start: "cd apps/backend/.medusa/server && npx medusa start",
    healthcheck: "/health",
    healthcheckTimeout: 300,
    preDeploy: "cd apps/backend/.medusa/server && npx medusa db:migrate",
    replicas: { "ams": 1 },
    deploy: { preDeployTimeoutSeconds: 600 },
    domains: ["sales.dieseldrive.co"],
  });

  return project("diesel-drive-backend", {
    variables: { managed: false },
    resources: [backend],
  });
});
