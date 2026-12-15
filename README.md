# Three Playground

[Open the live gallery](https://wcandillon.github.io/three-playground/) · [Retine](https://retine.dev/)

Six animated studies built with TypeScript, Vite and Three.js `WebGPURenderer`. They share a procedural studio panorama, lighting, orbit camera and a single renderer. The header shows the active backend, including WebGL 2 when Three.js falls back.

| [Cobalt Twist](https://wcandillon.github.io/three-playground/#cobalt) | [Solar Drift](https://wcandillon.github.io/three-playground/#solar) | [Paper Bloom](https://wcandillon.github.io/three-playground/#bloom) |
|:---:|:---:|:---:|
| [![Loop of cobalt plates](public/previews/cobalt.webp)](src/examples/cobalt.ts) | [![Golden particle disk](public/previews/solar.webp)](src/examples/solar.ts) | [![Spiral of red petals](public/previews/bloom.webp)](src/examples/bloom.ts) |
| Instanced geometry | GPU particles | Parametric surfaces |
| **[Thin Film](https://wcandillon.github.io/three-playground/#prism)** | **[Jade Tide](https://wcandillon.github.io/three-playground/#tide)** | **[Liquid Metal](https://wcandillon.github.io/three-playground/#mercury)** |
| [![Iridescent bubbles](public/previews/prism.webp)](src/examples/prism.ts) | [![Green wave field](public/previews/tide.webp)](src/examples/tide.ts) | [![Deforming chrome droplet](public/previews/mercury.webp)](src/examples/mercury.ts) |
| Fresnel shading | Wave interference | TSL displacement |

## Run locally

Use Node.js 22.12 or newer and a browser with WebGPU support.

```sh
npm ci
npm run dev
```

Open the local Vite URL. Drag to orbit, scroll or pinch to zoom, and use the sliders to adjust the scene. Left and right arrow keys switch scenes. Space toggles playback, R resets the scene and F expands it. Reduced motion starts paused.

## Retine

[The integration](src/retine.ts) calls `observeThree` after `renderer.init()` and before drawing. In development the debugger docks on the left, or below the scene on small screens. Close it to see the gallery alone. **Inspector** opens it again. Development sessions stay out of Fleet. Explicit debugger captures can still upload.

Production builds, including `npm run preview`, report GPU and renderer information, errors, shader and pipeline timings, and frame intervals to Retine. The SDK keeps one session per page load. The session records the initial scene and errors use the active scene path. Switching scenes disposes their resources and keeps the same observed renderer.

The [compiled web SDK](vendors/retine-sdk-0.5.0.tgz) is a preview package installed through the lockfile. No private registry is needed. **For your own deployment**, replace the project ID, public write key and app metadata in [src/retine.ts](src/retine.ts). The browser key can append reports only.

## Add a study

1. Create `src/examples/<id>.ts` using [the Example interface](src/studio.ts). Add meshes to the provided group. Return a control label and an `update(seconds, parameter)` function. The parameter ranges from 0 to 1.
2. Add the example to [the list](src/examples/index.ts). Its ID determines the hash, preview image and source link. The gallery releases mesh and point geometries, materials and instances. Return an optional `dispose()` for other resources.
3. Run `npm run previews` and commit the WebP thumbnails with the source.

## Test and deploy

```sh
npx playwright install chromium
npm test
npm run previews
```

With Chrome installed, use `CHANNEL=chrome npm test` and `CHANNEL=chrome npm run previews` instead. The browser checks exercise the production build, navigation, reduced motion, playback, scene parameters and reset. Automated sessions do not report to Retine.

`npm run build` type-checks and builds into `dist/`. [GitHub Actions](.github/workflows/pages.yml) deploys that directory to Pages on pushes to `main`. To deploy a fork, select **GitHub Actions** under **Settings → Pages** and update the links to your repository.
