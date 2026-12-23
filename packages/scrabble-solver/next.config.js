/* eslint-disable @typescript-eslint/no-var-requires */

const path = require('path');

module.exports = {
  reactStrictMode: true,
  sassOptions: {
    loadPaths: ['./src', path.join(__dirname, '../../node_modules/include-media/dist')],
    quietDeps: true,
  },
  // Force HTML revalidation on every navigation. Next.js's SSG ETag is derived from
  // the page-data hash (the getStaticProps output), so getStaticProps embeds a per-build
  // SHA to make that hash — and therefore the ETag — change between deploys. Without
  // it, an unchanged page-data lets the browser 304 stale HTML that points at chunks
  // the new server no longer has.
  async headers() {
    const cacheControl = { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' };
    return [
      { source: '/', headers: [cacheControl] },
      { source: '/404', headers: [cacheControl] },
    ];
  },
  webpack(config, { isServer, dev, webpack }) {
    config.module.rules.push({
      test: /\.svg$/i,
      issuer: /\.[jt]sx?$/,
      use: ['@svgr/webpack'],
    });

    if (!isServer) {
      // Next unconditionally bundles ES2019-2022 polyfills into its client runtime,
      // but every browserslist target implements those methods natively.
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /polyfills\/polyfill-module/,
          path.join(__dirname, 'empty-module.js'),
        ),
      );
    }

    if (!isServer && !dev) {
      const WorkboxPlugin = require('workbox-webpack-plugin');

      config.plugins.push(
        new WorkboxPlugin.InjectManifest({
          swSrc: path.join(__dirname, 'src/service-worker/index.ts'),
          swDest: path.join(__dirname, 'public/service-worker.js'),
          /**
           * Next serves only `_next/static/`. Its manifests and `server/` bundles land in the
           * same compilation, and one 404 fails the whole precache install.
           */
          include: [/^static\//],
          // The networks that read boards from images are saved on first use, see `service-worker/boardModels.ts`
          exclude: [/\.map$/, /^static\/media\/.+\.(bin|wasm)$/],
        }),
      );
    }

    return config;
  },
};
