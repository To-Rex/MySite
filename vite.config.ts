import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
import { resolveSiteUrl } from './scripts/site-url.mjs'

/** `/men` is its scene and nothing else, so its document asks for the scene's code, which would otherwise wait for React to. */
const menScene: Plugin = {
  name: 'men-scene',
  transformIndexHtml: {
    order: 'post',
    handler(html, { chunk, bundle }) {
      if (chunk?.name !== 'men') return
      const scene = Object.values(bundle ?? {}).find((file) => file.type === 'chunk' && file.name === 'MenScene')
      if (scene?.type !== 'chunk') throw new Error('men.html: no MenScene chunk to ask for')
      return [scene.fileName, ...scene.imports]
        .filter((file) => !html.includes(file))
        .map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${file}` }, injectTo: 'head' }))
    },
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), menScene],
  define: {
    // Canonical and og:url come from here. Baked in rather than read at runtime
    // so the value is identical to the one written into robots.txt and
    // sitemap.xml after the build. See scripts/site-url.mjs.
    'import.meta.env.VITE_SITE_URL': JSON.stringify(resolveSiteUrl()),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      // Netlify serves dist/404.html, with a 404 status, for any path it has no file for.
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        notFound: fileURLToPath(new URL('./404.html', import.meta.url)),
        // And dist/men.html for /men, which is reached by typing the address and no other way.
        men: fileURLToPath(new URL('./men.html', import.meta.url)),
      },
      output: {
        // three.js gets its own cacheable chunk; fiber/drei are chunked automatically behind the lazy scenes.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
          // The loader the walk reads its car models with is a chunk of its own, fetched only by a
          // walk that loads them: in three's chunk, every page with anything 3D on it would carry it.
          if (id.includes('node_modules/three/examples/jsm/loaders/')) return 'gltf'
          if (id.includes('node_modules/three/')) return 'three'
          if (id.includes('node_modules/motion') || id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) return 'motion'
          return undefined
        },
      },
    },
  },
})
