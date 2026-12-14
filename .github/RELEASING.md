# Releases

Replace the contents of `.github/release-notes.md` when bumping the version.
Start with `## vX.Y.Z` and write one short bullet per user-visible change
under `### Changes`. Keep relevant advisory links. Add `### Upgrade notes`
only for migration steps or changes in compatibility. Use the existing file
as a template. Preview with a full checkout and Python 3.11 or later:

```sh
python3 .github/release_notes.py vX.Y.Z
```

The workflow checks the summary before publishing. It generates pinned
install commands, minimum versions, documentation links and the comparison
from the tagged source. Stable releases compare with the previous stable
tag. Previews compare within their series or fall back to the last stable tag.

Push the matching tag to publish to npm. Once npm succeeds, the workflow
creates the GitHub release. Prereleases use the npm `next` tag. Rerunning
the workflow preserves an existing release.
