// Fascinating Charts pool data for random.html — charts with one
// story each, told in three seconds: two centuries of classics in
// the public domain, two charts drawn natively from Our World in
// Data's open data (CC BY), one drawn from this site's own Bitcoin
// data, one rebuilt from the heartbeat-scaling literature, and one
// rebuilt from Kurzweil's computing dataset as updated by BCA
// Research.
// Loaded lazily by ensureCharts() in random.html the first time the
// Fascinating Charts tab, a #charts link, or a Loved gallery
// holding loved chart entries needs it; window.CHARTS_DATA mirrors
// the shape of the other pools' entries.
// 2026-12-03: five of the staged candidates joined the deck on
// Johnny's picks — The Sudden Eight Billion, The Children Who
// Lived, Zero to 6,473 Worlds, How Safe Is Your Bitcoin? and
// Where Do You Land? (deck of ten). The Keeling Curve and The
// Fifty-Year Doubling remain staged, unpicked.
// 2026-12-10: The Line That Reached the Brain joined the deck on
// Johnny's pick (deck of eleven).
window.CHARTS_DATA = [
  {
    "id": "one-allowance-of-heartbeats",
    "name": "One Allowance of Heartbeats",
    "sub": "The heartbeat budget of mammals — Levine, 1997",
    "overview": "A mouse's heart races at 600 beats a minute and is spent in two years. A blue whale's turns over about fifteen times a minute and lasts eighty-five. Multiply the rate by the lifetime and the two arrive at nearly the same place: every mammal, fast or slow, gets roughly the same number of heartbeats — and spends them at its own speed.",
    "details": [
      "The totals on this chart run from 0.43 billion (rat) to 1.39 billion (rabbit) — a threefold spread — while heart rates run 40-fold and lifespans 42-fold. The product refuses to move.",
      "Cardiologist Herbert J. Levine published the pattern in 1997: across the mammals he plotted, lifetime heartbeats averaged 7.3 × 10⁸ — about three-quarters of a billion.",
      "The blue whale's heart was first measured in 2019: as low as 2 beats a minute on a deep dive, up to 37 at the surface. The ~15 on this chart is the resting rate the measurers themselves predicted — and even the largest animal that has ever lived lands inside the band."
    ],
    "img": "charts-img/heartbeats.png",
    "source": "https://pubmed.ncbi.nlm.nih.gov/9316546/",
    "credit": "Data: MSD Veterinary Manual; Levine, Journal of the American College of Cardiology (1997); Goldbogen et al., PNAS (2019); NOAA Fisheries — chart drawn for this page",
    "deep": "<p>The idea is older than the chart. In 1997 the cardiologist Herbert J. Levine set the resting heart rates of mammals against their lifespans and found the two locked together: heart rate falls as lifespan rises, so precisely that their product — the number of beats in a life — stays roughly constant. His average across species was 7.3 × 10⁸ beats, about three-quarters of a billion, and the dashed line on this chart marks it. Levine himself claimed the constancy only 'within an order of magnitude' — a pattern, not a law — and this chart is drawn to that honest standard.</p><p>This version was drawn for this page, and every total on it was recomputed from two ingredients, with one rule for each so nothing is cherry-picked: the heart rate is the midpoint of the MSD Veterinary Manual's published resting range for the animal, and the lifespan is a typical lifespan — never a record maximum — from the same manual and standard references (the whale's 85 years is the middle of NOAA's 80–90). Nothing here is copied from the viral version of this chart, though the seed of this card was one, shared by Giuliano Mana. Rebuilt honestly, the band widens a little: the viral chart's tidier totals turn out to lean on mixing laboratory lifespans for some animals with pet lifespans for others. With one set of definitions the spread is 0.43 to 1.39 billion — and the pattern still holds.</p><p>Why should it hold? A heart beat is a unit of living: the physicist M. Ya. Azbel calculated that the energy burned per body atom per heartbeat is about the same in all animals, so a lifetime's energy budget, divided by the size of each beat's spend, yields a near-fixed count of beats. Small animals burn fast and live briefly; large ones burn slowly and live long; the ledger balances.</p><p>Two honest footnotes. The whale's heart defied prediction when it was finally measured in 2019 (Goldbogen and colleagues, with a suction-cup ECG): it slows to 2 beats a minute on deep dives — far below the predicted resting rate of about 15 used here — and races to 37 at the surface. And one mammal breaks the budget entirely: us. At some 65 beats a minute over 80 years, a human heart beats about 2.7 billion times — roughly triple the allowance. Levine's guess at the reason was modern civilisation itself: medicine, sanitation and safety have stretched a lifespan our hearts were not sized for.</p>"
  },
  {
    "id": "snow-cholera-map",
    "name": "The Map That Found the Pump",
    "sub": "John Snow, London, 1854 — cholera deaths, house by house",
    "overview": "Every black bar on this map is a cholera death, stacked at the house where it happened. The bars pile up in one place — around the public water pump on Broad Street, Soho. Physician John Snow drew the map to prove cholera rode in the water, not the air; the pump's handle was removed, and a science — epidemiology — was born.",
    "details": [
      "Snow counted 'upwards of five hundred fatal attacks of cholera in ten days' within 250 yards of the Broad Street pump; over the outbreak's six weeks, 616 people died and 574 bars appear on this map.",
      "The dotted line is Snow's own boundary: every house inside it was closer, by street, to the Broad Street pump than to any other — and the deaths obey it.",
      "The map appeared in the second edition of Snow's 'On the Mode of Communication of Cholera' (1855), after the parish removed the pump handle on 8 September 1854."
    ],
    "img": "charts-img/snow-cholera-map.webp",
    "source": "https://commons.wikimedia.org/wiki/File:Snow-cholera-map-1.jpg",
    "credit": "John Snow (1855) — public domain",
    "deep": "<p>London in 1854 believed cholera travelled in foul air. Snow believed it was swallowed — in water. The Broad Street outbreak gave him a natural experiment: deaths were not spread evenly over Soho, they were stacked, house by house, around one pump. The map is the argument: find the densest stack of black bars, near the middle of the map on Broad Street (today's Broadwick Street), and you find the pump.</p><p>The exceptions prove it as much as the cluster. The workhouse on Poland Street, with its own well, sat in the middle of the outbreak and lost almost no one; the brewery on Broad Street, whose workers drank beer and the brewery's own water, lost none at all. Snow's dotted boundary line — a hand-drawn Voronoi diagram, decades before the term existed — marks the set of houses for which Broad Street was the nearest pump by walking distance, and the deaths fall inside it.</p><p>Honesty requires one footnote Snow himself acknowledged: the outbreak was already fading when the handle came off on 8 September, as the neighbourhood had largely fled. The map's triumph is not that it ended this outbreak, but that it showed how to find the cause of the next one.</p>"
  },
  {
    "id": "bitcoin-one-straight-line",
    "name": "One Straight Line",
    "sub": "Bitcoin against its power-law trend, 2010–2026 — this site's own chart",
    "overview": "Plot Bitcoin's price on log–log paper and the wildest ride in markets straightens out: fifteen years of manias and crashes, strung along a single rising line. The line is a power law in time; the band around it is the trend's corridor, floor to ceiling. As this card was drawn, price was visiting the floor again — the zone this site's indicator calls cheap.",
    "details": [
      "The model, the same one drawn on this site's Bitcoin page: typical price = 10^−16.493 × (days since the genesis block)^5.688; the corridor runs from 0.40× to 2.51× that typical price.",
      "The trend is the story, not a cage: the young market's bubbles poked far above the ceiling (2011, 2013), and price has closed below the floor only briefly, three times in fifteen years.",
      "Last close drawn here: 30 November 2026, $59,584 — just below the corridor's floor."
    ],
    "img": "charts-img/bitcoin-corridor.png",
    "source": "https://johnny-oneal.com/bitcoin.html",
    "credit": "This site's Bitcoin page — model after Giovanni Santostasi's power law; prices: daily closes (blockchain.info / Yahoo)",
    "deep": "<p>Why a straight line? Both axes are logarithmic: the horizontal counts days since Bitcoin's genesis block (3 January 2009) and the vertical counts dollars. A power law — price growing as a fixed power of time — is a curve on ordinary paper but a straight line on log–log paper, and Bitcoin's whole history, from seven cents to six figures, hugs one.</p><p>The shaded band is the same corridor this site's Bitcoin page draws: the floor at 0.398× the trend's typical price and the ceiling at 2.512×, the model's ±2σ range. The page's own reading of history is printed there too: price has closed below the floor only briefly, three times in fifteen years — while the early bubbles, when Bitcoin was a toy market, overshot the ceiling wildly. As the market has deepened, the swings have damped toward the band.</p><p>Where is price now? The last close in this drawing, $59,584 on 30 November 2026, sits just below the floor — which is why this site's indicator, built on this same chart, reads Bitcoin as cheap. The model says how stretched price is, never when it will move.</p>"
  },
  {
    "id": "solar-thousand-times-cheaper",
    "name": "Sunlight, a Thousand Times Cheaper",
    "sub": "The price of a solar panel watt, 1975–2025 — Our World in Data",
    "overview": "In 1975, one watt of solar panel cost $132.38 in today's money — a panel for a house cost more than the house. In 2025 the same watt costs twelve cents. Drawn on a log scale, the fifty-year fall is nearly a straight line down: no energy technology in history has become cheaper so fast, for so long.",
    "details": [
      "The fall is 99.9%: $132.38 per watt in 1975 to $0.12 in 2025, inflation-adjusted — roughly a thousand-fold.",
      "The pattern has a name, Swanson's law: every time the world's total solar production doubles, the price of a panel falls by about a fifth — learning by doing, compounded for fifty years.",
      "In the 1970s solar was for satellites and remote lighthouses; at twelve cents a watt it is, in sunny places, the cheapest electricity ever made."
    ],
    "img": "charts-img/solar-price.png",
    "source": "https://ourworldindata.org/grapher/solar-pv-prices",
    "credit": "Data: IRENA (2025), Nemet (2009), Farmer & Lafond (2016) — via Our World in Data (CC BY)",
    "deep": "<p>This is a learning curve, the same shape as the famous fall in computing costs. Solar panels are manufactured goods, not fuels: nobody has to find or dig the sunlight. So each doubling of cumulative production taught factories to make the next watt cheaper — thinner silicon wafers, bigger glass, automated lines — and the price fell about 20% per doubling, decade after decade.</p><p>The figures are the global average price of a solar photovoltaic module per watt of capacity, adjusted for inflation into 2025 dollars. The series is a composite: Nemet's data for 1975–2003, Farmer & Lafond's for 2004–2009, and IRENA's module price benchmarks from 2010 on — Our World in Data stitches and documents them openly, which is why this card names them.</p><p>One honest caution: the chart shows the price of the panel, not of a whole installed system or of electricity at the socket — labour, inverters, land and storage cost extra. But the panel was once nearly all of the cost; its thousand-fold fall is what dragged solar from space probes to rooftops to the cheapest new power source across much of the world.</p>"
  },
  {
    "id": "life-expectancy-doubled",
    "name": "A Lifetime, Doubled",
    "sub": "World life expectancy at birth, 1800–2023 — Our World in Data",
    "overview": "For all of human history until recently, a newborn could expect to live about 28 years — in 1800 the world average was 28.5, and in 1900 still only 32. Then the line bends and does not stop: 73.2 years in 2023. In little more than a century, humanity more than doubled its lifetime — the quietest, largest fact of the modern age.",
    "details": [
      "The engine of the rise is children surviving: most of the gain came from infant and child deaths collapsing, not from old age stretching.",
      "Two wounds are visible in the line: the sharp notch around 1960 is China's famine during the Great Leap Forward; the small dip at the end is COVID-19 — after which the line recovered to a new high.",
      "Before 1950 the world's figures are historians' benchmark estimates (Riley, 2005); from 1950 they are the UN's annual records."
    ],
    "img": "charts-img/life-expectancy.png",
    "source": "https://ourworldindata.org/grapher/life-expectancy",
    "credit": "Data: Riley (2005), Human Mortality Database, UN World Population Prospects (2024) — via Our World in Data (CC BY)",
    "deep": "<p>Life expectancy at birth is an average with a brutal sensitivity: when many children die before five, the average collapses even if adults routinely reach 60. In 1800 roughly two children in five died young, worldwide — so the average life was 28.5 years, even though a person who survived childhood could expect decades more. That is why the line stays flat for so long, and why it rises so fast once clean water, vaccines, antibiotics and nutrition start saving children at scale.</p><p>Read the line's texture. The smooth climb after 1950 is the UN's annual data — and it has scars: the plunge around 1960, when famine in China killed tens of millions and briefly dragged the whole world's average down by years; and the notch in 2020–21 for COVID-19, followed by recovery to 73.2 in 2023, the highest ever recorded. The long straight segments before 1900 are not annual measurements but benchmarks — historians' reconstructions for scattered years, joined by the line.</p><p>No single invention did this. It is the sum of sewers and soap, vaccines and vitamins, midwives and mosquito nets — thousands of small rescues, compounding. If one chart in this collection deserves the word hopeful, it is this one.</p>"
  },
  {
    "id": "the-sudden-eight-billion",
    "name": "The Sudden Eight Billion",
    "sub": "World population, 10,000 BCE–2023 — HYDE, Gapminder & the UN, via Our World in Data",
    "overview": "For ten thousand years the line barely moves: 4.5 million people in 10,000 BCE, still under a billion in 1800. Then, inside two centuries — a blink of this chart — it goes vertical: 1.6 billion in 1900, 8.1 billion in 2023. The most dramatic shape in all of data is simply us.",
    "details": [
      "The first billion took all of human history, arriving around 1804. The eighth billion took eleven years: 2011 to 2022.",
      "Half of everyone alive today was added after 1975 — the world's population has doubled inside a single living lifetime (4.07 billion in 1975, 8.09 billion in 2023).",
      "The engine was death retreating, not births exploding: children stopped dying while families were still large — and once family size fell too, the growth rate began its long decline. Demographers expect the line to level off later this century."
    ],
    "img": "charts-img/population.png",
    "source": "https://ourworldindata.org/grapher/population",
    "credit": "Data: HYDE (2023), Gapminder (2022), UN World Population Prospects (2024) — via Our World in Data (CC BY); chart drawn for this page",
    "deep": "<p>The flat part of this chart is not empty data — it is ten thousand years of history compressed into a line that will not rise. Agriculture, cities, empires and plagues all happen along that floor: the population grows from 4.5 million to a few hundred million, and every surge is answered by famine, disease or war. As late as 1800 the whole species numbered 983 million — fewer people than live in India today.</p><p>Then the floor ends. What changed was not desire but survival: clean water, vaccines, antibiotics and food that travelled. Death rates fell first, birth rates a generation later, and in the gap between those two falls the line goes vertical — 2.5 billion in 1950, 6.2 billion in 2000, 8 billion in November 2022. The growth rate itself peaked in the late 1960s at about 2% a year and has fallen ever since, which is why the UN's demographers project a peak of roughly ten and a half billion late this century, then a slow decline: the vertical chapter is a one-time event in the species' story.</p><p>Honesty about the early numbers: before 1950 the figures are reconstructions — the HYDE project's historical estimates and Gapminder's compilations, built from censuses, tax rolls and parish records where they exist and modelled where they don't. The exact height of the flat line is uncertain by some millions. Its flatness is not in doubt, and neither is the wall at the end: from 1950 the counts are the UN's, and they are census-grade.</p>"
  },
  {
    "id": "the-children-who-lived",
    "name": "The Children Who Lived",
    "sub": "Under-five mortality, the world, 1800–2024 — UN IGME & Gapminder, via Our World in Data",
    "overview": "In 1800, of every 100 children born on Earth, about 43 died before their fifth birthday — in rich countries and poor ones alike. The line stays cruel for a century, then falls off a cliff: 25 in 100 by 1950, 9 by 1990, under 4 in 2024. It may be the greatest rescue in the human record, and it happened almost unannounced.",
    "details": [
      "The spike near 1918 is the influenza pandemic; the smaller notch around 1960 is famine in China — the same wounds that scar this deck's life-expectancy card.",
      "What did it was unglamorous: clean water and sewers first, then vaccines, antibiotics, oral rehydration salts, mosquito nets and fuller bowls — arriving country by country, decade by decade.",
      "This one line powers two others in the deck: children surviving is most of why life expectancy doubled, and why the population line went vertical."
    ],
    "img": "charts-img/child-mortality.png",
    "source": "https://ourworldindata.org/grapher/child-mortality",
    "credit": "Data: UN Inter-agency Group for Child Mortality Estimation (2025); Gapminder (2015) — via Our World in Data (CC BY); chart drawn for this page",
    "deep": "<p>Read the flat part first, because it is the hardest to believe: for the whole of recorded history, in every society we can measure, somewhere between a quarter and a half of all children died young. Sweden's superb parish records, the best in the world, show about 43 in 100 in 1800 — and Sweden was lucky. Parents in every century planned their hearts around this number; it is the water the whole pre-modern world swam in.</p><p>The cliff, when it comes, is not one invention but a procession: water filtration and sewers in the late 1800s (the line bends), germ theory made practice, then after 1950 the procession becomes a flood — antibiotics, vaccination campaigns, oral rehydration (a pinch of salt and sugar in clean water, called by The Lancet perhaps the century's most important medical advance), and rising nutrition. Country by country the rate fell through 20, then 10, then 5 in 100. The world crossed under 4 in the 2020s.</p><p>Honesty about both ends. The 1800 figure is a reconstruction — Gapminder's historical estimates, anchored in the few countries with good early records; the true world figure could be a few points either way, though nothing can make it small. And the modern figure, measured by the UN's child-mortality group from surveys and registries, still names a tragedy at scale: under 4 in 100 meant about five million children in 2024. The line's direction is the story of the age. Its height is the work left.</p>"
  },
  {
    "id": "zero-to-6473-worlds",
    "name": "Zero to 6,473 Worlds",
    "sub": "Confirmed exoplanets, 1992–2026 — NASA Exoplanet Archive",
    "overview": "Until 1992 the number of planets known beyond our solar system was zero — as it had been for all of human history. Then two turned up, circling the corpse of a star. The staircase since: 46 by 2000, a Kepler-driven leap past 1,000 in 2014, 5,000 crossed in 2022 — and 6,473 confirmed worlds on the day this card was drawn.",
    "details": [
      "The first two, in 1992, orbit a pulsar — a spinning stellar corpse — betrayed by their tug on its clockwork pulses. The first planet around a sun-like star came in 1995: 51 Pegasi b, a Jupiter-sized world on a four-day orbit nobody had thought possible.",
      "Both great steps on the staircase are one telescope: NASA's Kepler (2009–2018), which stared at 150,000 stars waiting for planets to cross them. Its harvest was confirmed in waves — 872 planets in 2014 alone, 1,504 in 2016.",
      "The count is conservative by construction: a world enters NASA's confirmed list only when the evidence holds up. Thousands of candidates wait in the queue — and from Kepler's statistics, astronomers reckon there are more planets than stars."
    ],
    "img": "charts-img/exoplanets.png",
    "source": "https://exoplanetarchive.ipac.caltech.edu/",
    "credit": "Data: NASA Exoplanet Archive, composite planet table (queried 2 December 2026) — chart drawn for this page",
    "deep": "<p>For thousands of years the question 'are there other worlds?' belonged to philosophy, and the honest answer was that nobody knew of a single one. The first crack came from an unlikely place: in 1992 Aleksander Wolszczan and Dale Frail found planets around PSR B1257+12, a pulsar — the blasted remnant of an exploded star, about as unpromising an address as the universe offers. Three years later Michel Mayor and Didier Queloz found 51 Pegasi b around an ordinary star (a Nobel Prize followed in 2019), and the staircase begins.</p><p>The shape of the steps is the shape of the instruments. Ground telescopes with ever-finer spectrographs added planets by the dozen through the 2000s. Then Kepler, launched in 2009, industrialised the hunt: one unblinking stare, 150,000 stars, a dip in starlight each time a planet crossed. Kepler's planets were confirmed in bulk statistical waves, which is why the staircase jumps — 2014 and 2016 are not years of sudden discovery but years of sudden certainty, thousands of worlds verified at once.</p><p>This chart counts confirmed planets by their year of discovery, as catalogued in NASA's Exoplanet Archive on 2 December 2026 — 6,473 in total, a number that grows most weeks. It is a floor, not a census: the Archive holds thousands more unconfirmed candidates, and Kepler's sampling implies roughly one planet per star on average — hundreds of billions in this galaxy alone. Within one generation the count went from zero, where it had always been, to a staircase that has not paused since.</p>"
  },
  {
    "id": "how-safe-is-your-bitcoin",
    "name": "How Safe Is Your Bitcoin?",
    "sub": "Forty-two ways to hold Bitcoin, plotted by cost against safety — after Julian Figueroa (@kinetic_finance)",
    "overview": "Every way people keep Bitcoin, placed on one map by two questions: what does it cost, and how safe is it? The top-left corner is the promised land — cheap and safe. The bottom-right is the booby prize: paying extra to get rekt. Where a practice sits is the whole review.",
    "details": [
      "The top-left corner is boring on purpose: a passphrase on the seed, backups in two or more places, a test send before a big one, telling literally no one. The strongest custody on the map costs almost nothing — safety is mostly habits, not hardware.",
      "The deadliest corner is the free one: a seed phrase in a Notes app, a screenshot of the seed, the whole stack left on an exchange or in a phone wallet. Nothing in the bottom-left costs money; it costs everything, later.",
      "The bottom-right carries the subtler warning: complexity is its own risk. A 5-of-5 multisig with zero backups and a galaxy-brain setup you can't explain are expensive ways to lock yourself out — while the top-right admits a trade honestly: Bitcoin ETFs and MicroStrategy feel safe because someone else holds the keys, and you paid for that in fees and trust."
    ],
    "img": "charts-img/bitcoin-safety.png",
    "source": "https://x.com/kinetic_finance",
    "credit": "After Julian Figueroa · @kinetic_finance — chart drawn for this page",
    "deep": "<p>Read the map by its corners. Top-left, cheap and safe, is where the chart quietly tells you to live: a hardware wallet bought direct from its maker, a seed phrase rolled from dice or locked in steel, a passphrase as the twenty-fifth word, backups in more than one place, and the discipline of a small test send before a large one. None of it is glamorous and almost none of it costs real money — which is the chart's first argument: in self-custody, safety is a set of habits before it is a set of products.</p><p>The bottom half is two different ways to lose the same coins. Bottom-left is carelessness, and it is free: the seed typed into a Notes app or a .txt file, screenshotted, emailed to yourself, never backed up, or the whole stack left on an exchange or carried in a phone wallet. Bottom-right is over-engineering, and it is expensive: multisig with no descriptor backup, a 5-of-5 scheme where one lost key strands everything, a setup so clever its owner cannot explain it. One corner loses Bitcoin to thieves; the other loses it to the mirror.</p><p>One honest note about the dots themselves: every placement on this map is the original author's judgment call, reproduced here as published — an argument, not a measurement. Reasonable holders would nudge a few dots: a seed on paper sits low-left here, though paper kept properly has secured fortunes; Bitcoin ETFs sit up in the safe half, though what they make safe is the custody you handed away. Arguing with the dots is half the fun of the chart — and the arguing is the education.</p>"
  },
  {
    "id": "where-do-you-land",
    "name": "Where Do You Land?",
    "sub": "Paradigm's AI Compass — 56 public figures on the Prediction map, paradigm.xyz/compass",
    "overview": "Paradigm scored 56 of the people shaping AI — founders, researchers, presidents, one pope — and plotted them by what they expect: will AI transform the world or stay ordinary, and will it do more good or more harm? The result is a map of the argument itself, faces and all. Where do you land?",
    "details": [
      "One survey, three compasses. Prediction asks how things will go — transformative or ordinary, beneficial or harmful. Policy asks what should be done, accelerationist or decelerationist. Power asks who should decide, evolutionist or institutionalist. The big map is Prediction; the three small maps at the right show all three compasses as dots.",
      "Read the shape: the crowd runs down one diagonal. Top-right, the Optimists — Musk, Amodei, Hassabis, Altman — expect transformation and benefit. Bottom-right, the Pessimists — Yudkowsky at the very floor of the map, Hinton, Bengio, Bannon and Leahy near him — expect the same transformation and fear it. Almost nobody plotted thinks AI stays ordinary: the left half of the map is nearly empty, and the emptiness is the loudest statement on the page.",
      "The placements are Paradigm's estimates, not confessions. Under the map the site prints its own caveat: positions are inferred from each figure's public statements, unless they have taken it themselves. Figures are labelled by surname, and one medallion is initials only — Kapoor, where no photo runs."
    ],
    "img": "charts-img/paradigm-ai-compass.png",
    "source": "https://www.paradigm.xyz/research/compass/",
    "credit": "Paradigm — AI Compass (paradigm.xyz/compass); the Public figures map, captured from the live site, December 2026",
    "deep": "<p>The investment firm Paradigm built the AI Compass as an eighteen-question survey about AI's impact and development, scored on six measures and paired into three compasses: Prediction (how will things go?), Policy (what should we do?) and Power (who should decide?). Anyone can take the survey and land on the maps as a green marker. The Public figures map is the same instrument pointed at 56 people who were mostly never asked: their positions are estimated from their public comments, which the page states plainly underneath — 'Inferred from each figure's public statements, unless they have taken it themselves.'</p><p>The Prediction map is the one that travels, because its shape is the whole debate in one picture. The horizontal axis runs from Ordinary to Transformative, the vertical from Harmful to Beneficial, and the four corners carry faction names: Incrementalist, Optimist, Skeptic, Pessimist. The faces crowd the transformative edge in two camps that agree about the size of what is coming and disagree about everything else — Andreessen, Trump and Zuckerberg up the beneficial spine, Yudkowsky, Bannon and Leahy down the harmful one — while the ordinary half holds a sparse scatter of skeptics and incrementalists: Hanson, Kapoor, Narayanan, Marcus, Bender. The argument of our moment is not whether AI is big. On this map, that argument is already over.</p><p>One honest note about the dots, in the spirit of this deck: every placement is Paradigm's inference, an estimate drawn from speeches, posts and interviews — an argument, not a measurement, and the page says so itself. A few figures have since taken the survey and moved to their self-reported spots. Arguing with a placement is half the fun of the chart — and the arguing is the education.</p>"
  },
  {
    "id": "the-line-that-reached-the-brain",
    "name": "The Line That Reached the Brain",
    "sub": "Computing power per $1,000, 1900–2024 — Kurzweil's chart, updated by BCA Research",
    "overview": "In 1900, a thousand dollars of computing bought about one calculation a day — a mechanical engine, geared and slow. Since then the machines have been reinvented five times over — gears, relays, vacuum tubes, transistors, chips — and one thing has never changed: the computing a $1,000 buys has kept doubling, roughly every two years, for twelve decades. The line has crossed the estimated power of a mouse brain, and the newest machine on it — NVIDIA's B200 — sits just under the line drawn for a human brain.",
    "details": [
      "The two dashed lines are the chart's whole argument. Kurzweil estimated a mouse brain at about 10^11 calculations a second and a human brain at about 10^15; the machines crossed the mouse line in the early 2010s, and the B200 — about 5 × 10^14 calculations a second per $1,000 — is the first to come within a factor of two of the human one.",
      "Each change of technology should have broken the line, and none did: when gears could go no faster, relays took over; when relays stalled, vacuum tubes; then transistors, then chips. Five eras, one slope — that unbroken line is the evidence behind Kurzweil's 'law of accelerating returns', the claim that computing progress feeds on itself.",
      "Two honest cautions. The brain numbers are estimates, not measurements — Kurzweil's own book puts the human brain higher, at 2 × 10^16 calculations a second, counting every connection between its neurons; this chart draws the line where BCA's update puts it, at 10^15. And the modern points count a chip's simplest arithmetic at its peak rate — the measure the dataset has always used, applied generously to AI accelerators."
    ],
    "img": "charts-img/exponential-computing.png",
    "source": "https://en.wikipedia.org/wiki/The_Singularity_Is_Near",
    "credit": "Data: Ray Kurzweil, 'The Singularity Is Near' (2006); points after 2000 are BCA Research estimates (2026 update) — chart drawn for this page",
    "deep": "<p>The chart is Ray Kurzweil's. He first published the dataset in 'The Age of Spiritual Machines' (1999) and expanded it in 'The Singularity Is Near' (2006, p. 67): more than a century of machines, each reduced to a single number — how many calculations a second a thousand dollars buys — and plotted on a logarithmic scale. BCA Research has kept redrawing it since, extending it past the book with its own estimates; the 2026 update, shared by BCA's Peter Berezin, is the version this drawing follows, and the points after 2000 are BCA's, drawn rust-red.</p><p>Read it by its measure. Because the scale is logarithmic, each gridline up multiplies power by ten, so a steady doubling draws as a straight rising line. And because the measure is power per $1,000 — not the fastest machine money can buy — the chart's heroes are the cheap ones: a DEC PDP-8 or an Altair 8800 beats a CDC 6600 or an IBM 360, because what a dollar buys is the progress ordinary buyers actually received. Five times the underlying technology was replaced outright — electromechanical gears, relays, vacuum tubes, transistors, integrated circuits — and the line does not bend at any of the joins. That is the whole of Kurzweil's argument, and it is why the chart keeps being redrawn: if the line holds through every change of machinery, it might hold through the next one too.</p><p>The two dashed lines are estimates of a different kind. Kurzweil reckoned a brain's computing power by counting its parts — neurons, the connections between them, how fast they fire. His book's own arithmetic for the human brain gives 2 × 10^16 calculations a second (some 10^11 neurons × 10^3 connections each × 200 firings a second); BCA's update draws the human line lower, at 10^15, and the mouse at 10^11. Either way the lines are yardsticks, not equivalences: a neuron is not a transistor, and matching a brain's raw arithmetic would not by itself reproduce what a brain does. The chart's power is simpler — it makes a century of progress and the size of a brain visible on one ruler, and lets you watch the one approach the other.</p><p>This version was drawn for this page from the dataset as published: every diamond's position was read from BCA's printed chart (to about ±0.15 of a gridline decade, ±1 year), and nothing was copied from their graphic itself. Two honest artefacts of the source survive: EDSAC and BINAC, both 1949 machines, share a single diamond in BCA's rendering, and share one here; and two diamonds in the source carry no name — they are drawn, unnamed, rather than dropped. The shaded band is a fit through the points themselves, and it is a gentle curve, not a ruler-straight line: the pace of the dataset itself quickens in the accelerator years, which is part of what the chart has to say.</p>"
  }
];
