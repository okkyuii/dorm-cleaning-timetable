<a href="https://roomroster-app.pages.dev/"><img src="public/roomroster-share-v2.png" alt="RoomRoster — A simpler way to share weekly chores" width="100%" /></a>

<p align="center"><a href="https://roomroster-app.pages.dev/"><img src="public/roomroster-icon-192.png" alt="RoomRoster app icon" width="86" height="86" /></a></p>

# RoomRoster

**A little more together.** A simple web app for keeping shared living spaces clean and household responsibilities organized. Originally known as Dorm Cleaning Timetable.

![Release v2.0.0](https://img.shields.io/badge/release-v2.0.0-7b9b70?style=flat) ![Revision 2](https://img.shields.io/badge/revision-2-c4dab8?style=flat) [![Build check](https://github.com/okkyuii/roomroster/actions/workflows/build-check.yml/badge.svg)](https://github.com/okkyuii/roomroster/actions/workflows/build-check.yml) [![MIT code license](https://img.shields.io/badge/license-MIT%20(code%20only)-c4dab8?style=flat)](LICENSE)

[Open RoomRoster](https://roomroster-app.pages.dev/) · [Build checks](https://github.com/okkyuii/roomroster/actions) · [License](LICENSE)

## What it does

- **Weekly cleaning roster:** organize rubbish disposal, table cleaning, sink washing and floor sweeping.
- **Daily task lookup:** check assignments by day or filter by housemate.
- **Shared progress:** keep track of completed cleaning tasks.
- **Household chat:** communicate through Firebase-backed chat with Google sign-in.
- **Print-friendly timetable:** view a clean schedule with unassigned tasks left blank.

## Technology

| Layer | Tools |
| :--- | :--- |
| Interface | React, Tailwind CSS |
| Development and build | Vite, Node.js |
| Shared data and sign-in | Firebase, Google authentication |
| Hosting | Cloudflare Pages (free static hosting) |

## Performance snapshot

[<img src="docs/performance/roomroster-performance.gif" alt="Animated frontend performance benchmark: JavaScript heap, main-thread CPU task time, page rendering, and gzip asset size" width="100%" />](docs/performance/performance.json)

Measured on 2026-12-26 using headless Chrome 158.0.8127.88 on a GitHub-hosted Linux runner at 1280 × 800. The test loads the local static build and blocks all external requests, including Firebase. Memory is **JavaScript heap usage**, not total browser RAM; CPU is **main-thread task time** over the six-second sampling window, not system-wide CPU usage. GPU is not measured in this headless environment. These are reproducible test results, not live visitor telemetry.

[Raw benchmark data](docs/performance/performance.json) · [Benchmark run](https://github.com/okkyuii/roomroster/actions/runs/51934812697) · [Run a fresh benchmark](https://github.com/okkyuii/roomroster/actions/workflows/performance.yml)

## Getting started

Use Node.js 24 (the version used by the GitHub build check).

```sh
npm ci
npm run dev
```

For a production build and a local preview:

```sh
npm run build
npm run preview
```

GitHub automatically checks the build on pushes and pull requests to `main`. Deployment is separate: publish the verified static build to Cloudflare Pages. The [former GitHub Pages address](https://okkyuii.github.io/dorm-cleaning-timetable/) now redirects to RoomRoster; keep its redirect in place. The old GitHub Pages deployment command has been retired.

## Adapting the project

For another household, configure your own Firebase project, authentication and appropriate Firestore rules. Avoid putting sensitive personal information or credentials in the repository or shared data.

## License

The original source code is licensed under the [MIT License](LICENSE). Personal information, user data, course materials, branding and third-party assets are not covered by that license.
