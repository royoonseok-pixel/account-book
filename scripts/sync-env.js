const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "..");
const ENV_PATH = path.join(ROOT_DIR, ".env.local");

function parseEnvFile(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;

  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function resolveSupabaseEnv() {
  const fileEnv = parseEnvFile(ENV_PATH);
  const merged = { ...fileEnv, ...process.env };

  const url =
    merged.SUPABASE_URL ||
    merged.NEXT_PUBLIC_SUPABASE_URL ||
    merged.VITE_SUPABASE_URL ||
    "";

  const apiKey =
    merged.SUPABASE_API_KEY ||
    merged.SUPABASE_PUBLISHABLE_KEY ||
    merged.SUPABASE_ANON_KEY ||
    merged.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    merged.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    merged.VITE_SUPABASE_PUBLISHABLE_KEY ||
    merged.VITE_SUPABASE_ANON_KEY ||
    "";

  return { SUPABASE_URL: url, SUPABASE_API_KEY: apiKey };
}

function buildEnvConfigJs() {
  const config = resolveSupabaseEnv();
  return `// .env.local에서 자동 생성된 파일입니다 (.gitignore에 포함됨)\nwindow.__ENV__ = ${JSON.stringify(config, null, 2)};\n`;
}

if (require.main === module) {
  const isBuild = process.argv.includes("--build");
  const jsContent = buildEnvConfigJs();
  fs.writeFileSync(path.join(ROOT_DIR, "env-config.js"), jsContent, "utf8");

  if (isBuild) {
    const distDir = path.join(ROOT_DIR, "dist");
    fs.mkdirSync(distDir, { recursive: true });
    for (const file of ["index.html", "styles.css", "script.js"]) {
      fs.copyFileSync(path.join(ROOT_DIR, file), path.join(distDir, file));
    }
    fs.writeFileSync(path.join(distDir, "env-config.js"), jsContent, "utf8");
    console.log("dist 폴더 빌드 및 환경 변수 적용 완료");
  } else {
    console.log(".env.local -> env-config.js 동기화 완료");
  }
}

module.exports = { buildEnvConfigJs };
