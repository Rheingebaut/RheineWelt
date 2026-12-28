# Contract: `regions/<id>/content/fields.json`

The farm fields of a region. Made by `tools/bake/fields.py`, read by `src/world/fields/data.ts`. A region without the file has no such fields: its farmland stays as the ground picture shows it.

```json
{"credit": "…", "unit": 0.5, "kinds": ["wheat", "barley"], "fields": [
[0, 131, 212, [-14920, -5710, 66, 98, -120, 80], [-14900, -5690, 10, 0, 0, 10]]
]}
```

| Key | Meaning |
|---|---|
| `credit` | who has to be named |
| `unit` | metres of one step in the outlines |
| `kinds` | what stands on a field in winter: `wheat barley rape plough stubble maize_stubble catch_crop greens bare ridges`. A name the game does not know leaves the field as it is |
| `fields[]` | `[kind, direction, light, outline, hole, …]` |
| kind | place in `kinds` |
| direction | of the rows: whole degrees 0 to 179, from +x (east) towards +z (south) |
| light | how bright the aerial photo of the world is there on average: linear light in thousandths, 0 = not known |
| outline, hole | `[x, z, dx, dz, …]` in steps of `unit`: the first corner in world coordinates, then the way to the next one; not closed |

At most 96 fields may reach into one tile of 500 m; of more, the smallest are left out.
