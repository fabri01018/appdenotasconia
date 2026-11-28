/**
 * Portfolio Excerpt — Zero-CDN Offline WebView Editor Bundler
 *
 * Compiles TipTap, ProseMirror, custom extensions, and CSS into a single
 * self-contained HTML string exported as a JS module for `react-native-webview`.
 *
 * Key engineering details:
 *   - Produces a 100% offline bundle (no CDN requests, instant cold start)
 *   - Escapes inline `</script` and `</style` tokens to prevent premature tag closure
 *   - Runs a post-build assertion that fails if any external CDN URL slips into the output
 *   - Keeps WebView-specific resets separate so shared CSS works cleanly on Web too
 */

import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const entryFile = path.join(__dirname, 'editor.js');
const cssFile = path.join(__dirname, 'styles.css');
const outputDir = path.join(projectRoot, 'components', 'editor');
const outputFile = path.join(outputDir, 'editorHtml.generated.js');

async function build() {
  // 1. Bundle TipTap + ProseMirror + custom extensions into a single IIFE
  const jsResult = await esbuild.build({
    entryPoints: [entryFile],
    bundle: true,
    minify: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020', 'chrome90', 'safari14'],
    write: false,
    legalComments: 'none',
  });

  const bundledJs = jsResult.outputFiles[0].text;
  const safeJs = bundledJs.replace(/<\/script/gi, '<\\/script');

  // 2. Minify shared editor stylesheet
  const rawCss = fs.readFileSync(cssFile, 'utf8');
  const cssResult = await esbuild.transform(rawCss, {
    loader: 'css',
    minify: true,
  });
  const safeCss = cssResult.code.replace(/<\/style/gi, '<\\/style');

  // 3. Assemble self-contained offline HTML document
  const webviewResetCss =
    'html,body,#root{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#ffffff}' +
    'html[data-theme="dark"],html[data-theme="dark"] body,html[data-theme="dark"] #root{background:#151718}';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, interactive-widget=resizes-content" />
<style>${webviewResetCss}${safeCss}</style>
</head>
<body>
<div id="root"></div>
<script>${safeJs}</script>
</body>
</html>`;

  // 4. Guardrail: verify zero external CDN URLs remain in the generated bundle
  const forbiddenPatterns = [/esm\.sh/i, /unpkg\.com/i, /jsdelivr\.net/i, /cdnjs\.cloudflare/i];
  for (const pattern of forbiddenPatterns) {
    if (pattern.test(html)) {
      throw new Error(`Offline bundle check failed: found external CDN reference matching ${pattern}`);
    }
  }

  fs.mkdirSync(outputDir, { recursive: true });

  const moduleSource = `// AUTO-GENERATED — DO NOT EDIT MANUALLY.
export const EDITOR_HTML = ${JSON.stringify(html)};
`;

  fs.writeFileSync(outputFile, moduleSource, 'utf8');

  const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built offline TipTap WebView bundle (${sizeKb} KB)`);
}

build().catch((err) => {
  console.error('Failed to build editor bundle:', err);
  process.exit(1);
});
