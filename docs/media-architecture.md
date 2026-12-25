# ASPN Sports Central and Press Row

The existing live `/game/` game and `/game/admin/` inspection share a versioned
media presentation. Backend `SeasonNews` owns event detection, factual ranking,
editorial voices and bounded story selection. `SeasonCore.project` derives the
public edition without changing stored results, seeds, decisions, archives or
revisions. Existing packed and unpacked archives remain readable.

`season.media` carries short coverage, publication-round record snapshots,
featured story identifiers and independent ticker items. Facts come from recorded
box scores, the standings at publication and the actual unplayed schedule. Future
outcomes and private inputs are excluded. The client validates bounded fields
and links against the public season. All media inherits the authoritative Week 3
`currentSeason` gate; incomplete earlier weeks receive no season or media.

Opening editions omit standings and league position stories. Coaches Poll
coverage introduces those stories with the later standings. The Opening Five
summary limits its carousel and ticker to the original recorded segment,
excluding previews and the subsequent playing-time decision. The full
Press Row feed remains available separately.

`broadcast.js` renders the original red-and-white ASPN identity, Sports Central
and varied story graphics. Its eight-second carousel and independent continuous
ticker have explicit pause controls, hover/focus pausing, reduced-motion support
and cleanup. Approved local logos and existing player/jersey portrait rendering
provide imagery. Inactive carousel slides and duplicate ticker copies are hidden
from keyboard and assistive technology.

`press-row.js` renders a chronological, read-only fictional feed. Outlet voices
and visual identities distinguish national coverage, local reporting, statistical
analysis, a beat reporter and a commentator. Filters select For You, Your Team or
Around the League. Story, result and player links operate inside the existing
student controller; instructor equivalents only change the inspection view.

When Week 5 and current-season tools are both available, the student view
uses `poll.media` for coverage through the newest recorded round. Poll
editions supply dated ranking, vote and standings facts. The existing
carousel, ticker and Press Row share that feed. Before a ballot is confirmed,
no poll results or voting stories appear. Relocking Week 5 restores the
opening view without discarding votes or results.

Future coverage extends the versioned event detector/template registry when real
mechanics are implemented. Contracts, trades, attendance, injuries and other
future mechanics are not introduced by this release. No LLM, external image
generation, paid service, new website or additional hosting is used.

Deploy the compatible backend first at the existing URL, then `site/` using the
existing Pages workflow. Private release records and instructor procedures stay
under ignored `.local/docs/`.
