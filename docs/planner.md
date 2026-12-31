# Using the planner

## Views

| View            | For        | Controls                                                                    |
| --------------- | ---------- | --------------------------------------------------------------------------- |
| **View**        | Inspecting | Select a piece to see its details. Furniture stays locked.                  |
| **Explore**     | Walking    | WASD, click for mouse look, **E** to interact, Escape to release            |
| **Edit layout** | Arranging  | Drag furniture to move. Drag empty space to orbit, scroll or pinch to zoom. |

On a phone, use the left pad to walk and swipe to look.

- Choose **Edit this item** in View or **Edit layout** at the top. An amber bar and **Done editing** indicate editing is unlocked. Select **Done editing** to lock again.
- Dragging commits on release. The first move from Original creates a draft. Undo with Ctrl/Cmd+Z. Switch layouts at the top.
- Preview dimensions in centimetres, positions in metres, rotation and finish. Save to keep the preview. Discard or leave the item to cancel. **Restore original finish** clears just the saved tint.
- Size buttons step by five percent of the original dimensions. They scale the whole model including its details. The rotation slider snaps near 15° intervals. Type a precise angle or use **0°** to align with room axes.
- Model checks in View report the base room definitions. Test edited clearances in Explore.
- Additional pieces can be defined by an agent. Existing catalog additions remain editable.

## Measure

1. Choose **Measure** and pick two points.
2. Read the distance. Save it if you like, with your own **On site** value in centimetres.

- Points snap to corners. Hold Alt to stop that.
- The line is straight in 3D. Pick points at equal height for a horizontal gap.
- Measure again after moving furniture.

## Notes

1. Choose **Notes → Place a pin** and tap a surface.
2. Add a wish, link or photo. **Save** returns to the journal. **Save & place next pin** starts another pin immediately.

Tap a numbered label to edit. **Mark addressed** removes the pin from the view and keeps it under **Notes → Addressed**. Reopen it there. Numbers stay the same when pins are addressed. Reviewed pins can include a summary of changes and open questions.

## Hand notes to your assistant

1. Choose **Notes → Export notes & project**.
2. Save the file as `references/inbox/Raumwerk.json`.
3. Say: "Review my notes."

The file contains your photos, possibly with their location. Share it only privately.

## Files

- **Import project** replaces all layouts. Export a backup first.
- **Open scan** previews a GLB. It changes nothing.
- A GLB export is a snapshot without your layouts and notes.
