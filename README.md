<a href="https://roomroster-app.pages.dev/"><img src="public/roomroster-share-v2.png" alt="RoomRoster — A simpler way to share weekly chores" width="100%" /></a>

<h1 align="center">RoomRoster</h1>

<p align="center"><strong>A little more together.</strong><br>
An easy way to organize shared chores, keep track of progress, and make household life a little simpler.</p>

<p align="center">
<a href="https://github.com/okkyuii/roomroster/releases/tag/v2.0.0"><img src="https://img.shields.io/badge/release-v2.0.0-7b9b70?style=flat" alt="Release v2.0.0"></a>
<img src="https://img.shields.io/badge/revision-2-c4dab8?style=flat" alt="Revision 2">
<a href="https://github.com/okkyuii/roomroster/actions/workflows/build-check.yml"><img src="https://github.com/okkyuii/roomroster/actions/workflows/build-check.yml/badge.svg" alt="Build check"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT%20(code%20only)-c4dab8?style=flat" alt="MIT code license"></a>
</p>

<p align="center">
<a href="https://roomroster-app.pages.dev/"><strong>Open RoomRoster</strong></a> &nbsp;·&nbsp;
<a href="https://github.com/okkyuii/roomroster/releases">Releases</a> &nbsp;·&nbsp;
<a href="#performance-snapshot">Performance</a>
</p>

---

## A shared space, a shared routine

RoomRoster brings a weekly cleaning schedule, everyday tasks and household communication into one simple interface.

| Feature | What it does |
| :--- | :--- |
| Weekly roster | Organize cleaning responsibilities across the household. |
| Daily tasks | Find assignments by day or housemate. |
| Shared progress | Track completed chores together. |
| Household chat | Stay in touch using Firebase and Google sign-in. |
| Print-friendly view | Print a clean version of the schedule. |

## Performance snapshot

[<img src="docs/performance/roomroster-performance.gif" alt="Animated frontend benchmark showing JavaScript heap, main-thread CPU time, page rendering and compressed asset sizes" width="100%" />](docs/performance/performance.json)

**About this test:** Measured on 26 December 2026 in headless Chrome 158 on a GitHub-hosted Linux runner, at 1280 × 800. The local static build was tested with Firebase and other external requests blocked. Memory is JavaScript heap usage; CPU measures main-thread task time over six seconds; GPU was not profiled. These are test measurements, not live visitor telemetry.

[Benchmark data](docs/performance/performance.json) · [Verified run](https://github.com/okkyuii/roomroster/actions/runs/51934812697) · [Benchmark workflow](https://github.com/okkyuii/roomroster/actions/workflows/performance.yml)

## Built with

| Layer | Technology |
| :--- | :--- |
| Frontend | React, Tailwind CSS |
| Build | Vite, Node.js |
| Shared data and authentication | Firebase, Google sign-in |
| Hosting | Cloudflare Pages (free static hosting) |

## Getting started

Use Node.js 24, then install the locked dependencies and start a local preview:

```sh
npm ci
npm run dev
```

To build and preview the production frontend:

```sh
npm run build
npm run preview
```

**Deployment:** GitHub Actions checks each change to `main`. Publish the verified static build separately to Cloudflare Pages. The [former GitHub Pages address](https://okkyuii.github.io/dorm-cleaning-timetable/) remains a legacy redirect; the old deployment script has been retired.

For another household, configure a separate Firebase project and suitable authentication and database rules. Do not include private household information or credentials in public source code.

## License

Original source code is available under the [MIT License](LICENSE). Personal information, user data, course materials, branding and third-party assets are excluded.

---

<p align="center"><sub>RoomRoster · v2.0.0 · Revision 2</sub></p>
