import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createEmulator, type Emulator } from '@workos/emulate'
import viewArchboardDig from './api/view-archboard-dig'
import projectsApi from './api/projects'
import profileApi from './api/profile'
import projectShareApi from './api/project-share'
import livePresentationApi from './api/live-presentation'

function workosEmulatorDevApi(): Plugin {
  let emulator: Emulator | undefined

  return {
    name: 'workos-emulator-dev-api',
    apply: 'serve',
    async configureServer(server) {
      const clientId = 'client_01H000000000000000000000000'
      emulator = await createEmulator({
        port: 4100,
        hostname: 'localhost',
        seed: {
          users: [{
            email: 'dummy@archboard.test',
            first_name: 'dummy',
            email_verified: true,
          }],
          jwtTemplate: {
            content: '{"email":"{{ user.email }}"}',
          },
        },
      })

      process.env.WORKOS_CLIENT_ID = clientId
      process.env.WORKOS_API_BASE_URL = emulator.url
      process.env.WORKOS_API_KEY = emulator.apiKey

      server.httpServer?.once('close', () => {
        void emulator?.close()
      })

      console.info(`[WorkOS Emulate] listening at ${emulator.url}`)
    },
  }
}

function viewArchboardDigDevApi(): Plugin {
  return {
    name: 'view-archboard-dig-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0]
        if (pathname !== '/view-archboard-dig' && pathname !== '/view-archboard-dig/') return next()
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Auth-Token, Accept, Origin, X-Requested-With')
        res.setHeader('Access-Control-Max-Age', '86400')
        if (req.method === 'OPTIONS' || req.method === 'PUT') {
          await viewArchboardDig(req as never, res as never)
          return
        }
        next()
      })
    },
  }
}

function profileDevApi(): Plugin {
  return {
    name: 'profile-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0]
        if (!/^\/([a-f0-9]{32})\/profile\/?$/.test(pathname)) return next()
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Archboard-Email')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        await profileApi(req as never, res as never)
      })
    },
  }
}

function projectsDevApi(): Plugin {
  return {
    name: 'projects-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0]
        if (pathname !== '/api/projects') return next()
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        await projectsApi(req as never, res as never)
      })
    },
  }
}
function projectShareDevApi(): Plugin {
  return { name: 'project-share-dev-api', configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const pathname = (req.url ?? '').split('?')[0]
      if (pathname !== '/api/project-share' && !/^\/[a-f0-9]{32}\/live\/img\/(svg|png)\/[^/]+\.(svg|png)\/?$/.test(pathname)) return next()
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
      await projectShareApi(req as never, res as never)
    })
  } }
}

function livePresentationDevApi(): Plugin {
  return { name: 'live-presentation-dev-api', configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const pathname = (req.url ?? '').split('?')[0]
      const isSettings = pathname === '/api/live-presentation'
      const isPage = /^\/live\/presentation\/[^/]+\/?$/.test(pathname)
      if (!isSettings && !isPage) return next()
      const wantsJson = String(req.headers.accept ?? '').includes('application/json') || (req.url ?? '').includes('response=json')
      if (isPage && req.method === 'GET' && !wantsJson) return next()
      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      await livePresentationApi(req as never, res as never)
    })
  } }
}

export default defineConfig({
  plugins: [react(), workosEmulatorDevApi(), viewArchboardDigDevApi(), projectsDevApi(), profileDevApi(), projectShareDevApi(), livePresentationDevApi()],
  build: { sourcemap: true },
})
