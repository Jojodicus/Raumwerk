# Actions

A click uses built-in doors and switches in every view. In Walk, E uses what is under the pointer or within 2.4 m of the centre. Both change a boolean target. Actions interpolate in either direction at 1.35 progress units per second with smoothstep easing. motion clamps travel, rotates at the door pivot or translates along drawer +Z. Render and collision adapters consume the same pose. The switch uses the target immediately.
