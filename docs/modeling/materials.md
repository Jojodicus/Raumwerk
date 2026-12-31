# Finishes

Use MeshStandardMaterial with sRGB base colors and linear data maps. view.ts caches colors and configures ACES, antialiasing and device pixel limits. parquet.ts builds deterministic local boards with a 3.2 m repeat on horizontal faces. Edges currently reuse box UVs. Narrow screens start without shadow maps. Check surface scale and light response before adding textures. Never put source photos into the served directory.

finishes.ts creates deterministic fabric, rug, sky and wood maps shared by finish type. These use fitted part UVs. The sky is an illustrative view. Angled sunlight enters through non-shadow-casting panes. Decorative leaf, pot, pillow and drape meshes do not define room measurements.
