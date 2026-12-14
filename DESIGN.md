---
name: Mesh Foundry
description: Artwork-led vvd glass studio for local asset review
colors:
  text: "#f7f6f3"
  soft: "rgb(247 246 243 / 72%)"
  faint: "rgb(247 246 243 / 48%)"
  glass: "rgb(20 22 30 / 38%)"
  glass-strong: "rgb(18 20 28 / 70%)"
  edge: "rgb(255 255 255 / 11%)"
  edge-top: "rgb(255 255 255 / 16%)"
  accent: "#abbcff"
  on-accent: "#10131f"
  accepted: "#8fe6c4"
  candidate: "#ffd59a"
  open: "#ff9fb4"
  waiting: "rgb(255 255 255 / 48%)"
typography:
  headline:
    fontFamily: "Syne Variable, sans-serif"
    fontWeight: 700
  body:
    fontFamily: "Space Grotesk, sans-serif"
    fontWeight: 400
  readout:
    fontFamily: "JetBrains Mono, monospace"
    fontWeight: 400
rounded:
  canvas: "14px"
  card: "16px"
  inspector: "20px"
  control: "8px"
spacing:
  rail: "60px"
  status-row: "52px"
  inspector: "372px"
---

# Mesh Foundry glass studio

Mesh Foundry shares the vvd glass shell used by Scene Loom and Scene Rehearsal. Use its own geometry mark and let the concept or model occupy the workbench. The library explains stage progress across assets. The inspector brings the exact revision, feedback, source files and owner actions together.

## Colour and typography

| Role                       | Value                                |
| -------------------------- | ------------------------------------ |
| Text                       | `#f7f6f3`                            |
| Soft and faint text        | Text at 72% and 48%                  |
| Glass                      | `rgb(20 22 30 / 38%)` with 20px blur |
| Strong glass               | `rgb(18 20 28 / 70%)` with 28px blur |
| Edge and top highlight     | White at 11% and 16%                 |
| Accent                     | `#abbcff`                            |
| Accepted and resolved      | `#8fe6c4`                            |
| Candidate and needs review | `#ffd59a`                            |
| Open feedback and errors   | `#ff9fb4`                            |
| Not started                | White at 48%                         |

Use [client/tokens.css](client/tokens.css) for implementation values. Status uses an icon and a word. The phone library condenses stage tracks to icons and retains their text for assistive technology. Use Syne Variable for display headings, Space Grotesk 400/500 for interface text, and JetBrains Mono 400/500 for exact IDs, counts and measurements.

## Shell and motion

Place a 60px rail along the left and inset the 14px-radius canvas 8px at the top, right and bottom. Keep `overflow: clip` on the canvas so focusing a child cannot scroll it sideways. Put pickers and live service status in a 52px row. Give the desktop inspector 372px where space permits. At 760px and below, open the rail as an overlay and put the inspector in an expandable bottom sheet.

The fixed workshop backdrop and its canvas copy share one image variable and drift over 48 seconds. The canvas slightly deepens the tint so the glass takes its colour from the workshop while keeping labels legible. Use 20px glass for cards and the dock, and 28px strong glass for the inspector, menus, dialogs and notifications.

Use `cubic-bezier(.2,.9,.25,1.15)` for lifts and `cubic-bezier(.2,.8,.2,1)` for layout transitions. The mark opens or closes the rail over 0.5s on desktop. Stage and inspector selection indicators slide with the active control. Preserve the studio's MotionConfig reduced-motion setting.

## Workbench lighting

The three.js stage has a transparent clear colour, a warm directional key, a lavender fill and a soft hemispheric light based on Rehearsal. The model sits on a shallow plinth with a diffuse contact shadow and faint floor grid. An amber dashed rule reports height from the model bounds in metres. Front, side and reset views glide around the target in about 650ms. A drag takes over immediately. Compare shares the camera and playback clock. Show the original concept image in a rounded sheet with a deep shadow.

## Review surfaces

Keep the open revision ID visible in its view and the revision trail. Stage markers distinguish the newest candidate from the current stage approval. The Review tab keeps numbered notes with the exact revision. Revisions holds the trail and its linked work. Files contains exact downloads, render sets and Scene Loom handoff. The confirmation names the exact asset, stage and revision. Copy confirmation appears on the action for about 1.4 seconds and in a bottom-centred Sonner toast above dialogs.
