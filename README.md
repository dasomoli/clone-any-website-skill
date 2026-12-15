<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="Clone Any Website turns observation of a public webpage into a specification, clean implementation, and verified result">
</p>

# Clone Any Website

Clone Any Website is a Codex Skill for rebuilding public web experiences as
clean source—and proving the result. It is not screenshot-to-code: it observes
responsive behavior and meaningful interaction states, records an explicit
specification, rebuilds the experience, then captures matched target/clone
states and produces visual and runtime acceptance evidence.

Version 0.2 adds a deterministic Verified Reconstruction runner around the
existing Observe → Specify → Rebuild → Verify method.

## Hardened fork

[한국어 설치 및 업데이트](README.ko.md) · [Security model](docs/security/threat-model.md)

Use Node 20+, Python with Pillow, and a supported system Chrome installation.
Review the checkout and run `python3 -I install.py`. For updates, review the
new revision and use `python3 -I install.py --update`. A previous installation
is backed up outside skill discovery. Invoke explicitly.

## Use the Skill

```text
Use $clone-any-website to inspect, rebuild, and verify
https://example.com as clean local source.
```

The Skill routes to focused references for DOM, Three.js/R3F, Pixi/Canvas,
video, or public realtime experiences. It does not promise universal
pixel-identical output; exact and approximate subsystems are measured and
reported separately.

## Configure verification

Start a reviewed local preview independently. Copy the [example](clone-run.example.yaml)
into the project as `clone-run.yaml` and set a fresh output name. Configure
only public HTTPS URLs without credentials, query or fragment. Approve each
origin separately on the command line. From the project root use:

```sh
node "${CODEX_HOME:-$HOME/.codex}/skills/clone-any-website/scripts/run-verification.mjs" \
  --config clone-run.yaml --allow-origin https://example.com \
  --local-origin http://127.0.0.1:4173
```

The runner accepts no shell commands, output overrides or working directories.
Use `--target-only` for isolated baseline capture or `--clone-only` to compare
against a trusted baseline from the same run. See the [Korean guide](README.ko.md)
for dependencies and limitations.

## What gets generated

```text
.clone-any-website/runs/example/
├── config.resolved.json
├── target/<viewport>/<state>.png
├── target/metadata/<viewport>/<state>.json
├── clone/<viewport>/<state>.png
├── clone/metadata/<viewport>/<state>.json
├── diffs/<viewport>/<state>.heatmap.png
├── diffs/metrics/<viewport>/<state>.json
├── audit/target.json
├── audit/clone.json
├── report.json
└── report.html
```

`report.html` is portable, works from disk, uses relative images, and has no
CDN, remote font, or framework dependency. It includes a before/after slider,
metrics, Gate outcomes, capture errors, media timing, and runtime audits.

## Acceptance and exit codes

| Code | Meaning |
| --- | --- |
| `0` | Every configured Gate passed |
| `1` | Verification finished with a failed or skipped Gate |
| `2` | Invalid arguments, configuration, dependency, or file input |
| `3` | Capture stage failed |
| `4` | Local runtime failed to start or become ready |

Final report statuses are `ready_for_user_review`,
`passed_with_approximations`, `failed_with_residuals`,
`blocked_by_target_access`, `blocked_by_local_runtime`, and
`invalid_configuration`. A generated report is not automatically a pass;
`skipped` and `unverified` remain non-passing.

For dynamic targets, estimate the target's own variance before choosing Gates:

```bash
python3 clone-any-website/scripts/calibrate-variance.py \
  capture-1.png capture-2.png capture-3.png --pixel-threshold 16
```

Recommendations are advisory and never alter configuration.

## Security and tests

See [the threat model](docs/security/threat-model.md). Only use public, signed-out pages.
Run `npm ci --ignore-scripts --omit=optional --no-bin-links` and `npm run check`
with a supported Chrome installation and Pillow in the test Python environment.
The end-to-end test uses loopback fixtures and checks that a forbidden request fails.

## Repository map

The distributable Skill lives in [`clone-any-website/`](clone-any-website/).
Its `scripts/` directory contains the runner, capture, audit, report, comparator,
and variance tools; `references/` retains the stack-specific methodology; and
`assets/research-templates/` holds the specification contracts.

## License

MIT. See [LICENSE](LICENSE).
