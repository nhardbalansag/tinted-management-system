# AutoTint offline handoff

AutoTint currently documents USB communication, and its roadmap schedules SVG import after its motion and pen-drawing milestones. Tint Shop exports offline layout files for that future import workflow. [AutoTint repository](https://github.com/nhardbalansag/autotint-cnc), [AutoTint roadmap](https://github.com/nhardbalansag/autotint-cnc/blob/main/docs/ROADMAP.md)

Use the files to plan rectangular film blanks. Match the stock reference and orientation, then verify the final window contours before cutting.

## Export a job layout

Open a scheduled or in-progress job and find **Film cut plan**. The shop saves the plan produced at job conversion and saves a new revision when reservations are replanned. Each revision uses the approved quotation's dimensions, quantity, per-edge allowance, tint film and rotation rule. For a job created before TM13, the workspace can lay out the pieces against the active holds on demand.

The **Download cut plan JSON** and per-sheet **Download SVG** controls become available when every approved film piece fits. If a piece is unplaced, receive compatible film and run **Replan reservations**. Review the revision on the job before using an existing download.

### Cut-plan JSON v1

The header includes `kind: "tint-cut-plan"`, `schemaVersion: 1`, `units: "mm"` and `geometry: "rectangular-blank"`. The origin is the top-left of each sheet. X runs across the film and Y runs along the feed.

| Field | Meaning |
| --- | --- |
| `jobId`, `planRevision`, `quotationVersion`, `createdAt` | Job reference, reservation generation, approved quotation version, and Unix epoch milliseconds for that generation. |
| `template` | Source template ID and recorded revision. The revision may be null for earlier quotations. |
| `films` | Film IDs, codes and names from the approved quotation. |
| `patterns` | Approved window geometry and quantity, film ID, service ID and name, template window ID and position when available, and whether rotation is allowed. |
| `sheets` | Sized and numbered reserved film sections, with a source roll or remnant ID, film ID and per-piece placements. |
| `unplaced` | Pattern IDs and missing quantities in the job preview. This is empty in a downloadable file. |

The finished blank uses the glass width and height plus twice the per-edge allowance. Placements carry a `patternId`, `acrossMm`, `alongMm`, `widthMm`, `lengthMm` and a `rotation` of 0 or 90 degrees. A 90-degree rotation swaps the two blank dimensions and requires permission from the approved service.

Each sheet's `source.offsetAlongMm` is relative to the start of that job's reserved length on the named roll. Sections of the same roll are consecutive and include each previous section's waste buffer. A remnant has offset zero. `lengthMm` is the full reserved section or remnant and `layoutLengthMm` ends at the last piece. `bufferLengthMm` measures the extra roll length reserved for waste.

A sheet SVG uses the same orientation and actual dimensions in millimetres. It contains one rectangle per placed piece with a pattern ID and a viewBox that matches the sheet. Use its accompanying JSON to recover source stock, offset and approval metadata.

## Export template measurements

In **Vehicles**, open a template with saved window measurements and choose **Download vehicle pattern JSON**. The header includes `kind: "tint-vehicle-pattern"`, `schemaVersion: 1`, `units: "mm"` and `geometry: "rectangular-blank"`. It includes template identity, model years and revision. Each window includes its ID, position, glass dimensions, quantity, allowance and optional flag, with film and VLT recommendations where available. Orientation follows the service selected for the job.

## Validate a file offline

Run this command from the checkout folder after installing dependencies.

```sh
npm run cnc:validate -- "path/to/cut-plan.json"
```

The same command accepts a vehicle pattern JSON file. It checks the document version and schema. A cut plan also checks orientation, stock sections, bounds, overlap and piece counts. The validator exits with a nonzero status for invalid or incomplete files.
