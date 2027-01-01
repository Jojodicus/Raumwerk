# Interface

Rules for everything in src/app, src/index.html and style.css. Look at the finished screen before code is done: would someone who has never read the code understand every control?

## Before adding anything

1. Say in one sentence what the user wants to do and what they will click first. That click does it.
2. Look for the existing element. Make the thing itself act, such as the name of a product, before you place a button beside it.
3. Build only what was asked. Propose further actions in the answer. An extra that takes the obvious click away from the request is a defect.
4. Complaint about a control? Question the design that made it necessary. Do not add another control to repair it.

## Patterns

| Need                                        | Use                  |
| ------------------------------------------- | -------------------- |
| Something happened, perhaps with a way back | `toast`              |
| A problem that stays until solved           | `warn`               |
| A value was refused                         | `shake` at the field |
| News for screen readers only                | `say`                |
| Open a page                                 | A link, in a new tab |
| A choice or list                            | `.menu` popover      |

- A label says what something is or does. It never turns into a status message and back. Labels change only when the state does, such as Extend and Fold.
- One element, one action. Two buttons for one object need two clearly different purposes.
- Equal things look and behave equally in lists, toolbars and menus. A link looks like a link.
- Nothing moves, resizes or disappears because of feedback.
- A mark above the scene appears only in views where it is needed. It takes the main button alone, so panning and zooming go on below it. Register new ones in `mark` in pointer.ts.
- Feedback is visible above open menus and does not cover what it is about.

## Before you hand it over

Use it with mouse, keyboard and finger. Open captures at 1100 × 740, 390 × 844 and 844 × 390, with real and long names. Remove every element whose absence nobody would notice. Tests passing says nothing about design.
