<div align="center">

<img src="branding/header.svg" width="780" alt="Dorm cleaning Timetable.">

# Dorm Cleaning Timetable

</div>

A lightweight schedule for sharing household cleaning responsibilities.

[![Open timetable](https://img.shields.io/badge/live-timetable-587a67?style=for-the-badge)](https://okkyuii.github.io/dorm-cleaning-timetable/)

## Features

- Weekly roster for taking out rubbish, tidying tables, washing the sink, and sweeping floors.
- Daily task lookup and housemate filter.
- Print-friendly view, with unassigned tasks left blank.
- Google sign-in and Firebase-backed chat.

**Built with:** React, Vite, Tailwind CSS and Firebase.

## Local development

```sh
npm install
npm run dev
```

Build with `npm run build` and inspect the build with `npm run preview`.

If adapting this project for a different household, configure your own Firebase Web App and appropriate authentication and Firestore rules. Keep personal roster information, messages and credentials private.

The existing site is hosted with GitHub Pages. The repository's deployment script is `npm run deploy`.

