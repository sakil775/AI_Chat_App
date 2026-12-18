const { spawnSync } = require("child_process");

function getVercelHost() {
  const isProduction = process.env.VERCEL_ENV === "production";
  const host = isProduction
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
    : process.env.VERCEL_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL;

  return host ? host.replace(/^https?:\/\//, "").replace(/\/+$/, "") : "";
}

if (!process.env.REACT_APP_SITE_URL) {
  const vercelHost = getVercelHost();
  if (vercelHost) {
    process.env.REACT_APP_SITE_URL = `https://${vercelHost}`;
  } else if (process.env.VERCEL) {
    console.error(
      "Vercel did not provide a deployment URL. Set REACT_APP_SITE_URL to the frontend's public URL."
    );
    process.exit(1);
  } else {
    process.env.REACT_APP_SITE_URL = "http://localhost:3000";
  }
}

const build = spawnSync(
  process.execPath,
  [require.resolve("react-scripts/scripts/build")],
  { env: process.env, stdio: "inherit" }
);

if (build.error) {
  console.error("Could not start the frontend build:", build.error.message);
  process.exit(1);
}

process.exit(build.status === null ? 1 : build.status);
