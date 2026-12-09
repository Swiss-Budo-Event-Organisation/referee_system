# Frontend

The web app of SwissRef: a single-page app that talks to the Django REST API.

For the development stack, see the [README](../README.md#getting-started). For the rules on branches, commits, texts and tests, see [CONTRIBUTING.md](../CONTRIBUTING.md).

## Stack

- [React](https://react.dev) with TypeScript, built with [Vite](https://vite.dev)
- [React Bootstrap](https://react-bootstrap.github.io) and [Bootstrap 5.3](https://getbootstrap.com/docs/5.3/), styles in Sass
- [TanStack Query](https://tanstack.com/query) for API data, [axios](https://axios-http.com) for requests
- [React Router](https://reactrouter.com) for pages
- [i18next](https://www.i18next.com) for the texts in English, German and French
- [Vitest](https://vitest.dev) and [Testing Library](https://testing-library.com) for tests, [axe](https://github.com/dequelabs/axe-core) for accessibility checks

## Scripts

Run them in `frontend/`, or in the container with `docker compose exec app-frontend npm run <script>`.

| Script                 | What it does                                         |
| ---------------------- | ---------------------------------------------------- |
| `npm run dev`          | Starts the dev server on port 8080, with hot reload  |
| `npm test`             | Runs the tests once                                  |
| `npm run coverage`     | Runs the tests with a coverage report in `coverage/` |
| `npm run lint`         | Lints with ESLint, including the accessibility rules |
| `npm run format`       | Formats with Prettier                                |
| `npm run format:check` | Checks the formatting without changing files         |
| `npm run build`        | Type-checks and builds into `dist/`                  |
| `npm run preview`      | Serves the build from `dist/` on port 8080           |

The app reads the API address from `VITE_API_URL` when it is built. The Docker setup sets it to `http://localhost:8000`. In production it is empty, so the app calls the API on its own domain, or `https://` plus `API_DOMAIN` from `.env.prod` when the backend has a domain of its own.

## Structure of `src/`

| Folder                           | Content                                                                 |
| -------------------------------- | ----------------------------------------------------------------------- |
| `App.tsx`                        | The routes                                                              |
| `pages/`                         | One component per route                                                 |
| `features/<area>/`               | Components, hooks and helpers of one area, such as `Events` or `Grades` |
| `components/`                    | Components used across areas                                            |
| `hooks/`                         | Hooks used across areas                                                 |
| `layouts/`                       | The main layout, the user context and the page title                    |
| `lib/`                           | API client, authentication, types and helpers                           |
| `i18n/`                          | The i18next setup                                                       |
| `locales/<language>/<area>.json` | The texts, one file per language and area                               |
| `styles/`                        | The Sass entry point and the design tokens (`_tokens.scss`)             |
| `sw/`                            | The service worker: offline page, cached build, push notifications      |
| `test/`                          | Test setup and helpers, such as `renderWithProviders()` in `utils.tsx`  |

## Installable app and push notifications

The built app can be installed from the browser (`public/site.webmanifest`). Its service worker, `src/sw/sw.ts`, is built beside the app as `/sw.js` (see `vite.config.ts`, which fills in the files it caches) and has its own TypeScript settings, `tsconfig.sw.json`, because it runs in a worker. It caches the built files, shows `public/offline.html` when a page can't be loaded, and shows the push notifications of the backend. The development server has no service worker: try it with `npm run build` and `npm run preview`. `src/lib/push.ts` turns push notifications on and off for a device.

## Texts and design

- **Texts:** add every new text to `src/locales/` in all three languages. A test fails if one is missing. [CONTRIBUTING.md](../CONTRIBUTING.md#guidelines) has the details.
- **Design:** [DESIGN.md](DESIGN.md) has the tokens, status colours, components and navigation rules. Change it in the same pull request as the design.
