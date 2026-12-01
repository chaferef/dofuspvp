import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import esbuild from 'esbuild';
import { build as viteBuild } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function escapeInlineScript(code) {
  return code.replace(/<\/script/gi, '<\\/script');
}

function escapeInlineStyle(css) {
  return css.replace(/<\/style/gi, '<\\/style');
}

function collectReferencedAssetPaths() {
  const paths = new Set();

  const classesSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/data/classes.ts'), 'utf8');
  for (const match of classesSrc.matchAll(/imagePath:\s*'([^']+)'/g)) {
    paths.add(match[1]);
  }

  const spritesSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/utils/sprites.ts'), 'utf8');
  const summonMatch = spritesSrc.match(/SUMMON_SPRITE_PATH\s*=\s*'([^']+)'/);
  if (summonMatch) {
    paths.add(summonMatch[1]);
  }

  const arenasSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/data/arenas.ts'), 'utf8');
  for (const match of arenasSrc.matchAll(/backdropImageUrl:\s*'([^']+)'/g)) {
    paths.add(match[1]);
  }

  return Array.from(paths);
}

function resolveDiskAssetFile(assetPath) {
  if (assetPath.startsWith('/assets/')) {
    return path.join(ROOT_DIR, 'public', assetPath.slice(1));
  }
  if (assetPath.startsWith('/src/')) {
    return path.join(ROOT_DIR, assetPath.slice(1));
  }
  return path.join(ROOT_DIR, assetPath.replace(/^\/+/, ''));
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.svg') return 'image/svg+xml';
  return 'application/octet-stream';
}

async function main() {
  console.log('[standalone-html] Compiling Tailwind CSS via Vite build...');
  await viteBuild({ root: ROOT_DIR, logLevel: 'silent' });

  const distAssetsDir = path.join(ROOT_DIR, 'dist/assets');
  const cssFiles = fs
    .readdirSync(distAssetsDir)
    .filter((f) => f.endsWith('.css'))
    .sort();
  if (cssFiles.length === 0) {
    throw new Error('No compiled CSS file found in dist/assets');
  }
  const compiledCss = cssFiles
    .map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8'))
    .join('\n');

  console.log('[standalone-html] Bundling application as self-contained IIFE...');
  const bundleResult = await esbuild.build({
    entryPoints: [path.join(ROOT_DIR, 'src/main.tsx')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020', 'chrome100', 'firefox100', 'safari15'],
    minify: true,
    write: false,
    jsx: 'automatic',
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    plugins: [
      {
        name: 'ignore-css-imports',
        setup(build) {
          build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
        },
      },
    ],
  });

  const jsBundle = bundleResult.outputFiles[0]?.text;
  if (!jsBundle) {
    throw new Error('esbuild produced empty output');
  }

  const assetPaths = collectReferencedAssetPaths();
  const embeddedAssets = {};
  for (const assetPath of assetPaths) {
    const diskPath = resolveDiskAssetFile(assetPath);
    if (!fs.existsSync(diskPath)) {
      throw new Error(`Missing referenced asset: ${assetPath} -> ${diskPath}`);
    }
    const buf = fs.readFileSync(diskPath);
    const mime = getMimeType(diskPath);
    embeddedAssets[assetPath] = `data:${mime};base64,${buf.toString('base64')}`;
  }
  console.log(`[standalone-html] Embedded ${assetPaths.length} local image assets.`);

  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  const withoutModuleEntry = indexHtml.replace(
    /<script\s+type="module"\s+src="\/src\/main\.tsx"><\/script>\s*/i,
    '',
  );

  const headInject = `    <style>\n${escapeInlineStyle(compiledCss)}\n    </style>\n  </head>`;
  let standaloneHtml = withoutModuleEntry.replace('</head>', () => headInject);

  const bootstrapScript = `    <script>
      window.__IS_STANDALONE_HTML__ = true;
      window.__EMBEDDED_ASSETS__ = ${escapeInlineScript(JSON.stringify(embeddedAssets))};
    </script>
    <script>
${escapeInlineScript(jsBundle)}
    </script>
  </body>`;
  standaloneHtml = standaloneHtml.replace('</body>', () => bootstrapScript);

  const outPath = path.join(ROOT_DIR, 'public/colina-del-krosmoz-demo.html');
  fs.writeFileSync(outPath, standaloneHtml, 'utf8');

  const sizeMb = (Buffer.byteLength(standaloneHtml, 'utf8') / (1024 * 1024)).toFixed(2);
  console.log(`[standalone-html] Generated ${outPath} (${sizeMb} MB).`);
}

main().catch((err) => {
  console.error('[standalone-html] Failed:', err);
  process.exit(1);
});
