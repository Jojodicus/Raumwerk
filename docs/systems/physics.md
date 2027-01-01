# Collision

Rapier runs at 60 Hz with elapsed time capped at 100 ms per frame. The capsule radius is 0.24 m and half segment is 0.62 m. Crouching shortens the half segment to 0.26 m and lasts until there is headroom. Gravity integrates vertically with ground reset, snap and 0.16 m autostep. Architecture and stationary furniture use fixed colliders. Moving items use kinematic bodies at the evaluated pose. Debug lines include the player. Blocking a closing leaf and resolving edits into occupied space remain open.

The camera interpolates fixed-step positions. A short ray beneath the capsule uses the support plane within the contact margin to prevent solver nudges from becoming vertical eye motion. Tests cover seams and raised floors.
