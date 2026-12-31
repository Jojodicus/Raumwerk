# Finishes

Set `surface` on a part. finishes.ts caches one MeshStandardMaterial per surface and color.

| Surface                            | Use                                                       |
| ---------------------------------- | --------------------------------------------------------- |
| wood, stone, plaster, fabric, roof | Textured, tinted by the part color                        |
| ceramic, metal                     | Smooth white goods and fittings                           |
| glass                              | Clear pane                                                |
| mirror                             | Live reflection on the positive side of the thinnest axis |
| glow                               | Light panel. Off with its switch                          |
| sky, rug                           | Pictures stretched over the part                          |

textures.ts builds tileable maps with a real size in metres. geometry.ts projects them so scale stays constant. Wood grain follows the longest edge. sRGB applies only to color maps. Never put source photos into the served directory.

`radius` rounds box edges, `taper` narrows a cylinder, `turn` rotates a non-solid part and `path` bends a tube. These are visual. Furniture edges are rounded by 4 mm by default.

view.ts configures ACES, reflections and shadows. Shadows redraw only near something that moved. bounce.ts captures reflected light in small portions after a change, ignoring door swings, one grid per room from plain boxes. shading.ts adds contact shading. Both stay off on phones and without a GPU. lights.ts keeps the four closest lamps and windows lit, two on smaller graphics cards. Software renderers also skip relief and lamp shadows. `light` sets a lamp and `daylight` a window light. White rooms need less: start at 5 for a small bathroom.

Two finishes on one plane flicker. Keep them 1 mm apart or let one stop at the other. The audit reports these spots.
