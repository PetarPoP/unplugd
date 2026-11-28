import { createRouter } from '@tanstack/react-router'
import { LoadingScreen } from './components/EmptyState'
import { ErrorScreen } from './components/StatusScreens'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    // Route changes cross-fade and morph the nav indicator (styles.css).
    defaultViewTransition: true,
    // Data hooks may suspend or throw (src/lib/data), so every route gets these.
    defaultPendingComponent: LoadingScreen,
    defaultErrorComponent: ErrorScreen,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
