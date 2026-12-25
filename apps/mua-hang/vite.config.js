import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { viteSingleFile } from "vite-plugin-singlefile";

function gasHtmlCompatPlugin() {
  return {
    name: "gas-html-compat",
    closeBundle() {
      const htmlPath = path.resolve(process.cwd(), "dist/index.html");
      if (!fs.existsSync(htmlPath)) return;

      let html = fs.readFileSync(htmlPath, "utf-8");

      html = html
        .replace(/<link\b[^>]*\brel=["']modulepreload["'][^>]*>\s*/gi, "")
        .replace(
          /<script\b([^>]*?)\s+type=["']module["']([^>]*)>/gi,
          "<script$1$2>",
        )
        .replace(/\s+crossorigin(?=\s|>)/gi, "");

      const scripts = [];
      html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (match) => {
        const openTagMatch = match.match(/^<script\b[^>]*>/i);
        const closeTagMatch = match.match(/<\/script>$/i);
        if (!openTagMatch || !closeTagMatch) return match;

        const openTag = openTagMatch[0];
        const closeTag = closeTagMatch[0];
        let code = match.slice(openTag.length, match.length - closeTag.length);

        code = code.replace(/<\/script>/gi, "<\\/script>");
        code = code.replace(
          /\(function\(\)\{let \w+=document\.createElement\(`link`\)\.relList;[\s\S]*?fetch\(e\.href,n\)\}\)\(\);/,
          "",
        );

        scripts.push(`${openTag}${code}${closeTag}`);
        return "";
      });

      if (scripts.length > 0) {
        html = html.replace("</body>", `${scripts.join("\n")}\n  </body>`);
      }

      fs.writeFileSync(htmlPath, html, "utf-8");
    },
  };
}

export default defineConfig({
  plugins: [svelte(), viteSingleFile(), gasHtmlCompatPlugin()],
  base: "./",
  build: {
    target: "es2020",
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        codeSplitting: false,
      },
    },
  },
});
