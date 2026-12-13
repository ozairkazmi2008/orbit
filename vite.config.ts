import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

function resolveBuildGaMeasurementId(mode: string): string {
  const loadedEnv = loadEnv(mode, process.cwd(), '');
  const envId = (
    process.env.VITE_GA_MEASUREMENT_ID ||
    process.env.GA_MEASUREMENT_ID ||
    loadedEnv.VITE_GA_MEASUREMENT_ID ||
    loadedEnv.GA_MEASUREMENT_ID ||
    ''
  ).trim();
  if (/^G-[A-Z0-9]{4,20}$/i.test(envId)) return envId;

  try {
    const fbCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(fbCfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(fbCfgPath, 'utf-8')) as {
        measurementId?: string;
      };
      const fbId = (parsed.measurementId || '').trim();
      if (/^G-[A-Z0-9]{4,20}$/i.test(fbId)) return fbId;
    }
  } catch {
    // Ignore optional config parse error
  }
  return '';
}

export default defineConfig(({mode}) => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-ga4-gtag',
        transformIndexHtml(html: string): string {
          const gaMeasurementId = resolveBuildGaMeasurementId(mode);
          if (!gaMeasurementId || html.includes('googletagmanager.com/gtag/js')) {
            return html;
          }
          const snippet = [
            '    <!-- Google tag (gtag.js) -->',
            `    <script async src="https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}"></script>`,
            '    <script>',
            '      window.dataLayer = window.dataLayer || [];',
            '      function gtag(){dataLayer.push(arguments);}',
            '      window.gtag = gtag;',
            `      window.__ORBIT_GA_MEASUREMENT_ID__ = ${JSON.stringify(gaMeasurementId)};`,
            "      gtag('js', new Date());",
            `      gtag('config', ${JSON.stringify(gaMeasurementId)}, { send_page_view: false, anonymize_ip: true });`,
            '    </script>',
          ].join('\n');
          return html.replace('</head>', `${snippet}\n  </head>`);
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
