// Fascinating Charts pool data for random.html — charts with one
// story each, told in three seconds: two centuries of classics in
// the public domain, two charts drawn natively from Our World in
// Data's open data (CC BY), one drawn from this site's own Bitcoin
// data, and one rebuilt from the heartbeat-scaling literature.
// Loaded lazily by ensureCharts() in random.html the first time the
// Fascinating Charts tab, a #charts link, or a Loved gallery
// holding loved chart entries needs it; window.CHARTS_DATA mirrors
// the shape of the other pools' entries.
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
    "id": "minard-napoleon",
    "name": "The Army That Melted",
    "sub": "Napoleon's Russian campaign, 1812–13 — drawn by Charles Joseph Minard, 1869",
    "overview": "The most famous chart ever drawn. The wide tan band is Napoleon's army marching into Russia in 1812 — 422,000 men where it crosses the Niemen river, narrowing at every town on the road to Moscow. The black band underneath is the way back: 10,000 men. Below it all, a second chart records the temperature of the retreat, down to −30° on the Réaumur scale Minard used — about −38° in the Celsius terms we use today.",
    "details": [
      "The band's width IS the army: one millimetre stands for 10,000 men, so the army visibly bleeds away across the page — 422,000 at the Niemen, 100,000 at Moscow.",
      "The black return band is tied to a temperature line beneath the map: as the cold deepens past −20° Réaumur (about −25° Celsius), the band thins to a thread.",
      "Minard, a retired French engineer, drew it in 1869 at the age of 88 — Edward Tufte later called it 'probably the best statistical graphic ever drawn.'"
    ],
    "img": "charts-img/minard-napoleon.webp",
    "source": "https://commons.wikimedia.org/wiki/File:Minard.png",
    "credit": "Charles Joseph Minard (1869) — public domain",
    "deep": "<p>Minard's map does six things at once: it shows where the army was, which way it was moving, how large it was at every point, the towns it passed, the splitting and rejoining of its columns — and, underneath, how cold it was on each day of the retreat. Almost no chart since has carried so much in so little ink.</p><p>Read it left to right. The army crosses the Niemen in June 1812 in three great columns; detachments peel away to guard the flanks (the thinner bands breaking north toward Polotsk), and the main body reaches Moscow in September reduced to 100,000. Moscow was burning and empty of supplies, so the army turned for home along a more southerly road — the black band. At the Berezina river, crossed in late November in cold of −20° Réaumur and worse (about −25° Celsius), the band nearly vanishes: tens of thousands died or were captured in the crossing. Of the 422,000 who had entered Russia with the main army, about 10,000 recrossed the Niemen in December.</p><p>Minard drew it as an argument against war — he wrote that he wanted to move 'the hearts of men' against invasion. It remains the standard every data designer is measured against.</p>"
  },
  {
    "id": "nightingale-rose",
    "name": "The Rose That Reformed Hospitals",
    "sub": "Florence Nightingale, 1858 — why the soldiers were really dying",
    "overview": "In the Crimean War, British soldiers in hospital were dying of sickness, not battle. Nightingale's rose shows it at a glance: in each month, the pale blue wedge — deaths from preventable disease — swallows the small red wedge of deaths from wounds. She drew it because tables of numbers had failed to move anyone; this could not be un-seen.",
    "details": [
      "Every wedge is one month, and its AREA is the death toll: blue for preventable disease, red for wounds, black for all other causes.",
      "The right-hand rose is April 1854 to March 1855; the left-hand rose is the year after sanitary reforms — the blue collapses.",
      "For this work Nightingale became, in 1858, the first woman elected a Fellow of the Royal Statistical Society."
    ],
    "img": "charts-img/nightingale-rose.webp",
    "source": "https://commons.wikimedia.org/wiki/File:Nightingale-mortality.jpg",
    "credit": "Florence Nightingale (1858) — public domain",
    "deep": "<p>The diagram's own key, printed on it, explains the construction: the areas of the blue, red and black wedges are each measured from the centre, so a wedge twice as wide in area means twice as many deaths — Nightingale was careful to scale by area, not by radius, which is what makes the comparison honest.</p><p>The story the two roses tell is a before-and-after. In the first year (right), the winter months explode in blue: in January 1855 the blue wedge dwarfs everything else on the page, as typhus, dysentery and cholera tore through the overcrowded, filthy hospital at Scutari. In March 1855 a sanitary commission arrived, cleaned the sewers, improved ventilation and laundry — and in the second year's rose (left) the blue shrinks month by month until deaths from disease are a fraction of what they were.</p><p>Nightingale understood something modern: the audience for data is busy and powerful, and a chart is an argument. She sent the diagram to Parliament and the War Office as part of her campaign for army medical reform — and won.</p>"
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
    "id": "dubois-two-fans",
    "name": "The Two Fans",
    "sub": "W.E.B. Du Bois, Paris Exposition, 1900 — the work of a state",
    "overview": "Two fans opening from a single point: how Black and white Georgians earned their living in 1900, drawn by W.E.B. Du Bois and his Atlanta University students for the Paris Exposition. The red of farm work floods both fans almost identically — 62 of every 100 Black workers, 64 of every 100 white. The difference between the two lives hides in the thin slices at the edges.",
    "details": [
      "Black Georgians: farming 62%, domestic and personal service 28%, manufacturing 5%, trade and transport 4.5% — and the professions a hairline, about half of one percent.",
      "White Georgians: farming 64%, manufacturing 13.5%, trade and transport 13%, domestic service 5.5%, the professions 4%.",
      "The plate is one of 63 hand-drawn charts in the 'Exhibit of American Negroes' — assembled in a few months, shown in Paris in 1900, and awarded a gold medal."
    ],
    "img": "charts-img/dubois-occupations.webp",
    "source": "https://www.loc.gov/item/2005676812/",
    "credit": "W.E.B. Du Bois & Atlanta University (1900) — Library of Congress, public domain",
    "deep": "<p>In 1900, Du Bois — sociologist, co-founder of the NAACP a decade later — was asked to represent Black American life at the Paris Exposition Universelle. He and his students answered with data: 63 plates of hand-drawn statistics, years before 'data visualisation' had a name, in a bold modern style of reds, yellows and blues that still looks startlingly fresh.</p><p>This plate rewards a slow look. The two fans are built from the same five occupations, in the same colours, so the eye compares slice by slice. Farming dominates both — this was an agricultural state for everyone. But where the Black fan's second slice is domestic service (28% — cooks, maids, laundresses, servants), the white fan spreads into manufacturing (13.5%) and trade (13%). And at the fan's edge, the professions: 4% of white workers, against a sliver of about 0.5% of Black workers — the teachers, doctors and lawyers a Jim Crow state made nearly impossible.</p><p>The plates were shown in Paris, then largely forgotten in a Library of Congress archive for a century. They are now recognised as landmarks of American design — drawn, as Du Bois put it, to present 'the history and present condition of a people' in a form no visitor could argue with.</p>"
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
  }
];
