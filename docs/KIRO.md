# How Boo uses Kiro

Boo's promise is "lose nothing". Kiro is how that promise is kept while Boo is built: specs say what "nothing lost" means, steering keeps every change inside the rules, hooks refuse a commit that would lose a record or a dollar, and the same engine ships to other Kiro users as an MCP server, a custom agent, three skills and a Power.

Everything is in [`.kiro/`](../.kiro) and [`powers/`](../powers).

| | Count | Where |
| --- | --- | --- |
| Specs (requirements, design, tasks) | 13 specs, 191 acceptance criteria, 120 tasks done, 2 open | `.kiro/specs/` |
| Acceptance criteria traced to a check | 191 of 191 (100%) | `node bin/boo.mjs coverage --list` |
| Steering | 11 files (8 always, 3 by file) | `.kiro/steering/` |
| Hooks | 8 (3 blocking command hooks, 5 agent hooks) | `.kiro/hooks/` |
| Custom agent | `boo-migrator` | `.kiro/agents/boo-migrator.json` |
| Skills | 3 | `.kiro/skills/` |
| MCP server | 9 tools, 6 of them the migration engine | `mcp/server.js`, `.kiro/settings/mcp.json` |
| Powers | built: `boo-migrate`; used: Netlify | `powers/boo-migrate/` |
| Checks | 110 unit tests (23 of them property-based), 62 browser steps in 10 scenarios plus 3 browser properties over random screen sizes, 2 sealed certificates | `tests/`, `tests/e2e/`, `certificates/` |

## Kiro IDE

Boo is built in the Kiro IDE: specs run task by task from the task list, steering loads on every request, the agent hooks fire on save, and the command hooks guard every git command the agent runs. The `boo` command in `bin/boo.mjs` is Boo's own CLI, which Kiro's hooks call; it is not the Kiro CLI.

## Spec-driven development, and how it compares to chat

One spec per feature, each with user stories, WHEN/THEN acceptance criteria, a design and a task list:

| Spec | What it covers |
| --- | --- |
| `collect-old-app` | Phase 1: read the dying app screen by screen; ask what matters first |
| `find-workarounds` | Phase 2: rules first, Gemini for what rules can't read, every answer grounded |
| `clean-and-confirm` | Phase 3: old beside new, real choices, any change from the chat, checked |
| `swarm-migration` | Phases 4 and 5: crews through the new app's forms, then the proof |
| `boo-guide` | Boo the ghost: roaming, perching beside popups, the Netlify badge |
| `seance-and-afterlife` | Talk to the dead app; bury it; its ghost catches old habits in the new app |
| `raise-anything` | Any CSV, Excel file, screenshot or photo of paper, landing as what it really is |
| `export-anywhere` | Into any other app's import format, proved by reading the file back; every preset cites that app's own import help page |
| `proof-certificate` | SHA-256 sealed certificates, replayable from their source |
| `certificate-pdf` | A one-page PDF beside every sealed certificate, built in the browser, matching the JSON exactly |
| `boo-cli` | `boo raise`, `verify`, `certify`, `gate`, `coverage`, `hook` |
| `kiro-gates` | The hooks, git and CI gates, agent, skills, Power and MCP tools |
| `phone-support` | Boo on a 390px phone: one popup at a time, buttons in reach, rotation, reduced motion |

**How a spec ran: `phone-support`.** One prompt ("make Boo work on a phone") became requirements, a design and ten tasks. While writing the requirements Kiro asked six questions in a row: what happens on rotation, whether a Next button shows when there is nothing next, where the habit button sits, the animation fallback, how cut text is marked, and whether a popup recentres. Each answer was the same kind of call, so we wrote them once as steering (`decide-dont-ask.md`, below) and Kiro stopped asking. The design states three correctness properties: no sideways scroll, every button reachable, every popup inside the screen. At the final checkpoint task Kiro found that criteria in requirements 2, 6 and 7 and the rotation criteria had no tagged test, and asked whether to close the task anyway. We had it write the tests. The spec closed with 17 browser steps at 390x844, including rotation and reduced motion.

**Spec or chat.** Chat is quick for a one-line fix. Anything a person would notice goes through a spec, because a spec's criteria become test names, and `boo coverage` shows what was skipped. A chat change has nothing to check it against.

**Traceability.** Every test and browser step names the criteria it proves in its title, like `[raise-anything 3.4]`. `node bin/boo.mjs coverage` counts them, lists the rest, and fails on a name that no longer exists. Criteria without a test are listed honestly, not tagged onto tests that don't check them.

## Steering

| File | Inclusion | What it keeps true |
| --- | --- | --- |
| `product.md` | always | What Boo is, the five phases, the séance, the afterlife, raise anything |
| `tech.md` | always | Where things live; Gemini only on the server; every AI answer checked |
| `proof.md` | always | Done means AT REST; fix the engine, never the certificate; report only measured results |
| `grounded-ai.md` | always | Numbers must be in the source; kinds on fixed lists; Boo never claims what didn't happen |
| `calm.md` | always | One popup, no scrolling, the popup stays lit, details on demand |
| `decide-dont-ask.md` | always | Decide layout and edge cases from fixed defaults; ask only when data, deletion or cost changes |
| `public-repo.md` | always | No secrets, no home paths, no dashes, no customer data |
| `security.md` | always | Input caps, rate limits, nothing stored, password fields never touched |
| `voice.md` | `web/**`, `src/renderer/**`, `src/agent/**` | Boo's voice: short, friendly, plain English |
| `testing.md` | `tests/**` | Name criteria in tests; stub Gemini; a check that cannot fail is not a check |
| `old-habits.md` | `web/habits.js`, `raise.js`, `interpret.js`, `destinations.js` | Every hiding place has a home; read by kind of record; nothing to the bin |

**What made the biggest difference.** Two files. `proof.md` says a haunted certificate is fixed in the engine, never in the certificate, so the agent can't make a check pass by editing the expected result. `decide-dont-ask.md` turned a stream of layout questions into written defaults (content always shows, buttons live inside their card, cut text ends in an ellipsis, phone features are tucked away and never removed). Kiro keeps the questions that matter (what data moves, what gets deleted, what costs money) and decides the rest.

## Agent hooks

Three command hooks that **block**. They speak Kiro's hook protocol (`{"decision": "block", "reason": "..."}`, exit 2):

| Hook | Trigger | Does |
| --- | --- | --- |
| `boo-proof-gate.json` | PreToolUse, shell | On git commit, push or merge: replays every certificate; blocks if one is STILL HAUNTED, its seal is broken or the engine's result changed. Any other command passes at once. |
| `boo-stop-check.json` | Stop | Sends the agent back to work while a certificate is haunted or a test names a criterion that doesn't exist. |
| `public-repo-check.json` | PreToolUse, shell | On git commit: blocks dashes, env files, API keys and home paths in what is staged. |

Five agent hooks that **act** when files change:

| Hook | When | Asks the agent to |
| --- | --- | --- |
| `run-tests-on-save` | `web/**`, `src/**`, `tests/**` saved | Run the tests and fix what broke |
| `recertify-on-engine-change` | the reading, raising or proving code saved | Replay the certificates; fix the engine, never the certificate |
| `trace-criteria-on-spec-save` | any `requirements.md` saved | Write tests for the criteria no test names yet |
| `keep-specs-in-sync` | engine files saved | Tick finished tasks; add criteria for new behaviour |
| `check-voice-on-copy` | page or prompt text saved | Check new lines against the voice and calm steering |

**What we learned.** A spec task saves many files, and each save started another agent turn, so long spec runs crawled with all five agent hooks on. We now switch the agent hooks off for a long task run and back on to review it. The command hooks stay on all the time: they only act on git commands and the stop, and they finish in seconds.

The same gates run outside Kiro: `.githooks/pre-commit` (public repo check, tests, proof gate, criteria trace; enabled by `npm install`) and `.github/workflows/proof.yml` (tests, gate, trace, and a raise that is verified by replay).

## Property-based testing

**What it caught.** The `phone-support` design states correctness properties. Kiro turned three of them into browser properties: fast-check picks random screen sizes from 320 to 1024 wide in both orientations, and each one drives the real page in Edge. All three found real bugs that the fixed 390x844 browser steps had passed:

| Property | Counterexample | The bug | Screenshot |
| --- | --- | --- | --- |
| No sideways scroll | 322x323 | The page scrolled 8px sideways: the browser frame was 100% wide plus two 8px margins. The fixed 390px step missed it because its own assertion encoded the bug. | `tests/e2e/shots/prop1-horizontal-scroll-BUG.png` |
| Every action reachable | 523x718 | The Excel sample button was 34px tall, under the 44px touch target, on every phone width from 391 to 900. | `tests/e2e/shots/prop2-touch-target-BUG.png` |
| Popups fit the screen | 573x572 | The start card hung 4px off the left edge, from a desktop-only centring nudge never reset for phones. | `tests/e2e/shots/prop3-popup-spill-BUG.png` |

Each counterexample, cause and fix is written into `.kiro/specs/phone-support/design.md` under the property it broke. The properties now run with the browser steps, so these bugs can't come back.

The `certificate-pdf` spec uses properties the same way: for any certificate, the PDF's verdict, ticks, counts and seal match the JSON.

**Unit properties.** 23 more properties run with the unit tests. They test what no list of examples covers:

- CSV parsing keeps every row and cell, whatever the quoting, and a raised CSV round-trips with every named row coming out.
- Names lose stray marks, never the person.
- Model output can only fill real form fields, and the screen text sent to the model never runs past its caps.
- Nothing that needs a yes ever happens after a no.
- A look-alike address never passes as an allowed one.
- Boo never leaves the screen, whatever happens, and never stands on a ledge hidden behind a window.

## Kiro Powers

**Used: Netlify.** The live demo, [itsboo.netlify.app](https://itsboo.netlify.app), was checked through Kiro's Netlify Power instead of the dashboard. In one request the agent found the site from the GitHub repo, confirmed the production branch is `main` and that the build comes entirely from `netlify.toml` (the site's own build settings are empty), compared the latest deploy's commit with the tip of `main` and found them the same, and listed the environment variable names without their values, confirming `GEMINI_API_KEY` is set for production only. It found nothing to fix and changed nothing. As asked, it read key names, never values.

**Built: `boo-migrate`**, below, so other Kiro users get Boo's engine the same way.

## Custom agent, skills and Power

- **`boo-migrator`** (`.kiro/agents/boo-migrator.json`): loads the steering and the three skills, uses the `@boo` MCP tools, runs the proof gate and the public repo check before shell commands and the stop check when it stops. Its rule: never report a record, a dollar or a verdict a Boo tool didn't return in this session.
- **Skills**: `workaround-hunting` (every hiding place in old data and where it belongs), `grounded-ai` (how Gemini is used without being trusted), `boo-migration-workflow` (collect, analyse, clean, migrate, verify).
- **Power** `boo-migrate` (`powers/boo-migrate/`): `POWER.md`, `mcp.json` and a migration steering file, so any Kiro user can raise their own exports and get a sealed certificate.

## MCP

`mcp/server.js`, set up in `.kiro/settings/mcp.json`. With it, Kiro's agent works on real exports through the same engine the site uses, instead of guessing at a file's contents: it raises a CSV, tests corrections against the data before they apply, and checks a certificate's seal.

| Tool | Does |
| --- | --- |
| `boo_raise_csv` | Any export: columns worked out, hidden data found, clean files, sealed certificate |
| `boo_check_changes` | Corrections tested against the data before they apply |
| `boo_find_workarounds` | The demo app's shape: every workaround with an example |
| `boo_certify_sample` | The demo switch, end to end, against its hidden truth |
| `boo_verify_certificate` | Is this certificate's seal intact? |
| `boo_sample_old_app` | Slotly's raw records to try the others on |
| `boo_say`, `boo_status`, `boo_needs_you` | Talk through Boo the desktop ghost while Kiro works |

## See it working

```bash
npm install                      # also turns on the git pre-commit gate
npm test                         # 110 tests
node bin/boo.mjs gate            # both certificates AT REST
node bin/boo.mjs coverage --list # criteria named by a check, and the ones left
echo '{"tool_input":{"command":"git commit -m x"}}' | node bin/boo.mjs hook gate   # what Kiro's hook runs
node bin/boo.mjs raise web/samples/fittrack-members.csv --out build/gym
node bin/boo.mjs verify build/gym/certificate.json web/samples/fittrack-members.csv
npm run serve                    # then, in another terminal: npm run e2e
```
