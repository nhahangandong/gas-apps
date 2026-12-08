#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT_DIR = process.cwd();
const TEMPLATE_DIR = path.join(ROOT_DIR, "templates", "gas-vite-app");
const APPS_DIR = path.join(ROOT_DIR, "apps");

const rawName = (process.argv[2] || "").trim().toLowerCase();
const customTitle = (process.argv[3] || "").trim();

if (!rawName || !/^[a-z0-9-]+$/.test(rawName)) {
  console.error("Cach dung: pnpm new:app <ten-app> [Tieu de hien thi]");
  console.error("Vi du:     pnpm new:app bom-bep \"Tra cuu BOM Bep\"");
  process.exit(1);
}

if (!fs.existsSync(TEMPLATE_DIR)) {
  console.error(`Khong tim thay thu muc template: ${TEMPLATE_DIR}`);
  process.exit(1);
}

const targetDir = path.join(APPS_DIR, rawName);
if (fs.existsSync(targetDir)) {
  console.error(`Thu muc app da ton tai: ${targetDir}`);
  process.exit(1);
}

const appTitle =
  customTitle ||
  rawName
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

fs.mkdirSync(APPS_DIR, { recursive: true });

// Copy template, bo qua node_modules, dist va .clasp.json cua template (neu co)
fs.cpSync(TEMPLATE_DIR, targetDir, {
  recursive: true,
  filter: (src) => {
    const base = path.basename(src);
    return base !== "node_modules" && base !== "dist" && base !== ".clasp.json";
  },
});

// Cap nhat package.json cua app moi
const pkgPath = path.join(targetDir, "package.json");
if (fs.existsSync(pkgPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  pkg.name = `@apps/${rawName}`;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
}

// Thay the placeholder trong cac file text (.html, .js, .ts, .json, .md)
const TEXT_EXTS = new Set([".html", ".js", ".ts", ".jsx", ".tsx", ".json", ".md", ".css"]);

function replacePlaceholders(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      replacePlaceholders(fullPath);
      continue;
    }
    if (!TEXT_EXTS.has(path.extname(entry.name))) continue;

    const content = fs.readFileSync(fullPath, "utf8");
    const updated = content
      .replaceAll("__APP_NAME__", rawName)
      .replaceAll("__APP_TITLE__", appTitle);

    if (updated !== content) {
      fs.writeFileSync(fullPath, updated, "utf8");
    }
  }
}

replacePlaceholders(targetDir);

// Tao file .clasp.json mau de dien scriptId rieng
const claspSamplePath = path.join(targetDir, ".clasp.json.example");
if (!fs.existsSync(claspSamplePath)) {
  fs.writeFileSync(
    claspSamplePath,
    JSON.stringify({ scriptId: "DIEN_SCRIPT_ID_CUA_APP_NAY", rootDir: "dist" }, null, 2) + "\n",
    "utf8"
  );
}

console.log(`Da tao app moi tai: apps/${rawName}`);
console.log("Dang lien ket workspace bang pnpm install...");
execSync("pnpm install", { stdio: "inherit", cwd: ROOT_DIR });

console.log("\nHoan tat! Cac buoc tiep theo:");
console.log(`1. Copy apps/${rawName}/.clasp.json.example -> apps/${rawName}/.clasp.json va dien scriptId`);
console.log(`2. Chay thu: pnpm --filter @apps/${rawName} build`);
