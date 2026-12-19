# Sports Analytics: persistent storage proof of concept

Website: https://robertvandermolen.github.io/game/

This is a storage test for independent fictional leagues, not the sports
management game. It supports code-based record retrieval, sport selection,
confirmed saves, logout, and instructor management through local Python.

**Deployment status:** the private Google backend is deployed and connected.
Live Python and normal/Incognito Chrome tests passed, including persistent
readback and instructor updates. See the [recorded results](docs/verification.md#recorded-live-results).
Other browser families and a second physical device have not been tested.
The website never substitutes browser-only storage.

Start with the [architecture assessment](docs/architecture.md), then follow
the [Google setup instructions](docs/google-setup.md) and the
[live verification checklist](docs/verification.md). Browser CORS and
cross-device persistence require the actual anonymous Google deployment.

| Directory | Purpose |
| --- | --- |
| `site/` | Public frontend; only this directory is deployed by Pages |
| `backend/apps_script/` | Backend source to deploy in your private Google project |
| `tools/` | Dependency-free local Python instructor management |
| `tests/` | Offline backend, frontend and Python checks |
| `.local/` | Ignored private credentials, fictional codes and retry journals |

Student codes and the instructor token are generated locally. Only hashes are
stored in Google. Student actions use the row matched by their code; instructor
actions require a separate token. Server validation, script locks, versions
and durable mutation receipts protect updates. No student names, emails, IDs,
grades or grade conversion data are part of this schema. Live hidden simulation
data must never be added to public files.

The remote is `https://github.com/robertvandermolen/game.git`; the project base
path is `/game/`. HTML, assets, modules and configuration support that path.
The public repository retains its existing GitHub Actions deployment on pushes
to `main`. The separate personal Pages site is unchanged. Google setup needs
no paid plan or billing account. No alternative backend has been implemented.
