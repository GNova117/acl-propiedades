import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }
import { precacheManifestPlugin } from './scripts/precacheManifest.js'
import { robotsPlugin } from './scripts/robotsTxt.js'
import { fontPreloadPlugin } from './scripts/fontPreload.js'
import { bootSplashPlugin } from './scripts/bootSplash.js'
import { routePreloadPlugin } from './scripts/routePreload.js'

// https://vite.dev/config/
export default defineConfig({
  // Versión que se manda con cada error del navegador (los primeros 7 del commit que despliega Vercel).
  define: {
    __RELEASE__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || "dev").slice(0, 7)),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react(), precacheManifestPlugin(), robotsPlugin(), fontPreloadPlugin(), bootSplashPlugin(), routePreloadPlugin()],
  build: {
    rolldownOptions: {
      output: {
        // 566: lo que se baja al abrir cualquier página (marco del sitio, React, el router, i18next, Supabase…) va en DOS archivos
        // y no en ~45. Antes Rolldown lo partía en un fragmento por cada combinación de páginas que lo usaban (muchos de 100–800
        // bytes) y el navegador hacía ~45 peticiones solo para arrancar. Ahora:
        //   vendor-<huella>.js  las librerías (cambian solo al actualizar una dependencia: el navegador lo conserva entre despliegues;
        //                       antes react-dom iba dentro del archivo principal y se volvía a bajar en cada despliegue)
        //   index-<huella>.js   la entrada con todo el código propio de la carga inicial (grupo «app»: Rolldown lo junta con la entrada)
        // Lo de cada página sigue aparte, como antes. Probado: juntar también los fragmentos compartidos entre páginas bajaba de más.
        // OJO: con el código inicial en un solo archivo, un `await` de nivel superior en un módulo del arranque lo traba (la
        // página se queda en el logo, sin error): por eso lib/dataStore.js ya no lo usa. No volver a poner uno.
        codeSplitting: {
          groups: [
            { name: "vendor", test: /[\\/]node_modules[\\/]/, tags: ["$initial"], priority: 2 },
            { name: "app", tags: ["$initial"], priority: 1 },
          ],
        },
      },
    },
  },
  server: {
    port: Number(process.env.PORT) || 5173,
  },
})
