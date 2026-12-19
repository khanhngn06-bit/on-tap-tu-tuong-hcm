#!/usr/bin/env node
/**
 * scripts/build-standalone.js
 * Đóng gói toàn bộ dự án (index.html + CSS + 6 file chương + JS) thành 1 file HTML độc lập
 * tại dist/on-tap-tu-tuong-hcm.html để dễ chia sẻ hoặc mở offline bằng một cú click.
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const outDir = path.join(root, "dist");
fs.mkdirSync(outDir, { recursive: true });

let html = fs.readFileSync(path.join(root, "index.html"), "utf8");

// Inline CSS files
html = html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/g, (_, relPath) => {
  const full = path.join(root, relPath);
  const css = fs.readFileSync(full, "utf8");
  return `<style>\n/* ${relPath} */\n${css}\n</style>`;
});

// Inline local JS files
html = html.replace(/<script\s+src="([^"]+)"><\/script>/g, (_, relPath) => {
  const full = path.join(root, relPath);
  const js = fs.readFileSync(full, "utf8").replace(/<\/script>/gi, "<\\/script>");
  return `<script>\n/* ${relPath} */\n${js}\n</script>`;
});

const outFile = path.join(outDir, "on-tap-tu-tuong-hcm.html");
fs.writeFileSync(outFile, html, "utf8");
const kb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`Đã đóng gói bản độc lập: ${outFile} (${kb} KB) ✓`);
