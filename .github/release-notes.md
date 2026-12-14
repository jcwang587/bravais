## v0.5.0

### Changes

- Set `positionTolerance` in `readStructure` to keep nearby split sites distinct. The range is `1e-9` to `1e-3` per fractional coordinate, with `1e-3` as the default.
- Symmetry checks on expanded sites now account for species and occupancies.
- `readCif` and `readStructure` reject invalid cells, nonfinite coordinates, negative occupancies and site totals that overflow.
