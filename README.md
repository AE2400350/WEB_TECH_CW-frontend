# University Library Frontend

This repository contains the HTML, CSS, and browser JavaScript for the library booking website. Students can find a study room, book or cancel a slot, and reserve books. Library staff can record room check-ins, no-shows, pickups, and returns. The frontend calls the backend using JSON requests under `/api`. Sign-in uses the session cookie issued by the backend.

## Run locally

Keep this checkout in a folder named `WEB_TECH_CW-frontend` beside the `WEB_TECH_CW-backend` checkout. Follow the backend README to configure MySQL and start the server. Then open [the library website](http://127.0.0.1:5000). The backend serves these files so browser requests use the same origin. If you change the folder name or location, set `FRONTEND_DIR` in the backend environment to the absolute path of this checkout.

The frontend uses browser features and has no third-party packages. It follows the [course frontend starter](https://github.com/TKH-EH27/frontend-base).
