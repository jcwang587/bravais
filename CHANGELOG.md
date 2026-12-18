# Changelog

## 0.5.1 - 2026-12-18

- Atoms no longer show a thin white line from their centre up to 12
  o'clock. It appeared on atoms centred exactly on a column of pixels, most
  often the atom at the centre of the cell on a canvas an odd number of
  device pixels wide.

## 0.5.0 - 2026-12-14

- `readStructure` accepts `positionTolerance` in the input data, from `1e-9`
  to the default `1e-3` per fractional coordinate. A tighter tolerance
  keeps nearby split sites distinct when reading and expanding a structure
  and limits how far the drawing can move an atom onto a cell face.
- For a list of sites that is already expanded, symmetry operations must
  preserve each site's species and occupancies. Symmetry analysis gives
  the same result whichever way round equal shares of two species are
  listed.
- `readCif` and `readStructure` reject invalid cells, non-finite coordinates,
  negative occupancies and site totals that overflow. A non-finite
  coordinate could previously stall the search for nearby atoms.

## 0.4.1 - 2026-12-09

- `readCif` reads asymmetric units that list both halves of an atom split
  across a mirror. A list counts as already expanded only when most of its
  sites are images of others, and then keeps its occupancies. In any other
  list, where images of two listed sites land on one atom, their
  occupancies add up, and a total above 1 is scaled down to a full site.
- Rows within 1e-3 of each other, the tolerance at which images become one
  atom, join one site. Before, a second row 1e-4 to 1e-3 away could lose its
  species when the cell was filled.
- Rows flagged `_atom_site_calc_flag dum`, such as ring centroids, are
  skipped instead of drawn as atoms.
- Hall symbols are matched with their spaces, so `P 6 2` and `P 62` no
  longer give the same group.
- Symmetry analysis uses moyo 0.22.3, which fixes the search for elongated
  and skewed cells and bounds the closure search at loose tolerances.
- Finding atoms by position searches only the buckets the tolerance reaches,
  so reading and expanding large structures take about half the time.

## 0.4.0 - 2026-11-15

- `createViewer` and `createThumbnailRenderer` take a `background` option: the
  colour behind the structure, which atoms further back also fade into in the
  viewer. The default stays `#fafafa`.

## 0.3.2 - 2026-11-14

- The package is built with current build tools, and the comments in its
  type declarations state the lattice, site and symmetry conventions
  directly. Nothing changes in how structures are read, drawn or analysed.

## 0.3.1 - 2026-10-28

- A view's `scale` is now relative to the fit of the standard orientation, so
  a view state names one zoom wherever it is drawn. Before, the viewer
  measured the fit in the orientation it had last applied a view in, and the
  thumbnail renderer in the view's own orientation: a view saved after a
  rotation was restored at another zoom, resizing the viewer after a rotation
  changed the zoom, and the two renderers drew the same view at different
  zooms.

## 0.3.0 - 2026-10-25

- `readStructure(data)` reads a crystal structure given as plain data rather
  than a CIF: the lattice as parameters or vectors, the sites with their
  species, and the symmetry as operations (objects or strings such as
  `"-x, y+1/2, -z"`) or as space-group names. Structures read elsewhere, such
  as by another CIF reader, are then expanded, drawn and analysed like those
  from `readCif`, with the same checks: the operations must include the
  identity and fit the atoms. The data survives JSON and `structuredClone`,
  so it can cross workers, processes and IPC.
- `StructureError` is the base class of `CifStructureError` and of the new
  `StructureDataError`, which reports data `readStructure` cannot read.
- `readCif` reads every file as before.

## 0.2.1 - 2026-10-23

- `parseSymmetryOperator` is renamed `parseSymmetryOperation`, after the
  `SymmetryOperation` it returns, and its errors say "symmetry operation".
- Dead code is removed and internal names are made consistent; nothing else
  changes for users.

## 0.2.0 - 2026-10-20

- The first structure shows sooner, and the page no longer freezes while it
  waits: the viewer and the thumbnail renderer compile all their shaders at
  once when they are created, so the driver compiles them in parallel. On an
  M2 Max with nothing cached, the first frame comes after 0.4 s instead of
  0.7 s, and the longest freeze is 0.1 s instead of 0.65 s.
- Right after a viewer is created, while its shaders compile, `setLayers` and
  `render` draw once the shaders are ready instead of before they return.
- The README example runs as written: it gives the viewer's container a height
  and loads `examples/CoO.cif`, a COD structure the package now ships.

## 0.1.4 - 2026-10-19

- Switching structures is faster: the viewer keeps its compiled shaders
  instead of compiling them again, builds the axes once instead of leaking a
  new set on every switch, and resizes the canvas only when its size changes.
- The README, the package description and the doc comments are shorter and
  plainer.

## 0.1.3 - 2026-10-19

- A layer at opacity 0 is no longer drawn but still frames the view, so a
  viewer switching between two states of a structure keeps one centre and
  scale.
- moyo is a separate file, `dist/moyo-wasm.js`, loaded the first time a
  structure needs it, so `dist/bravais.js` shrinks from 1.1 MB to 87 kB. A
  CIF with an operator loop never loads it.
- Large structures read, expand and bond in about linear time: a P1 cell of
  27,000 atoms reads in 0.1 s instead of 5.6 s and expands in 0.03 s
  instead of 12 s.
- Bonds are listed by `start`, then `end`.
- `latticeFromParameters` and `latticeFromVectors` are exported, to build a
  structure from cell parameters or vectors.
- A thumbnail centres on its view's target when the target is not the
  origin.
- If three.js drops or renames a shader include that bravais patches, drawing
  fails with an error naming the include, instead of showing flat squares.
- `package.json` marks the package free of side effects and exports itself.
- The third-party notices credit three.js for the bundled TrackballControls
  addon.

## 0.1.2 - 2026-10-16

- README revised.

## 0.1.1 - 2026-10-16

- The TrackballControls addon is bundled, so the module's only bare import is
  `three`.

## 0.1.0 - 2026-10-15

First public release.

- Reads CIFs, applying the file's operator loop or the space-group operations
  from moyo when the loop is missing.
- `symmetryDataset(structure)`: moyo's analysis of the atoms, with the
  standard space group and its Hall setting, Wyckoff letters, site
  symmetries, and the structure in the standard cell.
- `typesetSymbol(symbol)`: a Hermann-Mauguin symbol as textbooks print it,
  Fm3̅m and P2₁/c, from the ASCII forms of moyo, spglib and CIF files.
- A rhombohedral symbol without `:H` or `:R` is read in the setting the
  listed atoms fit, or the cell shape selects. A file whose atoms are listed
  already expanded but do not close under its operations is refused instead
  of being drawn wrong.
- Expands the structure, repeats boundary sites as image atoms, and finds
  bonds with VESTA's cutoff table.
- Renders with three.js: ray-cast atoms, closed bond tubes, occupancy pies on
  shared sites, the cell frame, depth fading, and a trackball with inertia.
- A session element palette kept distinct in OKLab, an element legend, an a,
  b, c axes gizmo whose letters turn white over the arrows, layered viewers
  with transferable view states, and a shared thumbnail renderer.
