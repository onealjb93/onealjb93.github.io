"""Fetch weekly OHLCV bars from the Yahoo Finance v8 chart API.

One file, one purpose: build finance-chart-data.json for The Chart on
finance.html — the page's own chart (amber 200-week / blue 50-week /
violet weekly RSI), which replaced the TradingView embed on 2026-11-16
because the free widget cannot colour or thicken its two moving
averages separately (its overrides are keyed per study type, and both
averages are the same type).

Instruments: the S&P 500 (^GSPC), the Nasdaq Composite (^IXIC),
gold futures (GC=F), Bitcoin (BTC-USD), the VIX (^VIX), and Johnny's 22 scoreboard
stocks — plus, since 2026-11-16, every Nasdaq-100 constituent not
already in that set (NASDAQ100 below), carried CHART-ONLY for the
chart's second dropdown: their series are flagged "ndx" in the output
and the full constituent ticker list is written as "nasdaq100", so the
page can keep them out of the scoreboard, the Stack runner and the
backtest. Constituents already among the 22 keep their original
series (one series per ticker). Bars are weekly, as deep as Yahoo honestly serves (period from
2000-01-01), and each bar is dated by the Friday of its week — Yahoo
timestamps weekly bars inconsistently (some by the week's Monday, some
by its Friday, TSM occasionally by Saturday), so the Friday label is
the one convention that means the same week for every instrument.

Only completed weeks are kept: the still-forming current week's bar is
dropped, so the file's through-date is always the last finished Friday
(a Friday-evening run at/after 21:00 UTC keeps that day's bar).

Honesty rules (same as fetch_history.py / update_finance.py):
- No key, no Alpha Vantage calls: Yahoo's chart API is keyless, so the
  weekday AV budget is untouched.
- A failed instrument keeps its previous series from the existing
  finance-chart-data.json rather than vanishing. If an instrument has
  neither a fresh fetch nor a previous series, the run fails and the
  previous file is left untouched — a degraded file is never written.
- Bars with no close are skipped; a missing open/high/low falls back
  to that bar's close; a missing volume is 0 (the chart hides the
  volume pane for an instrument whose bars carry no real volume).

P/E history (added 2026-11-16; split fix 2026-11-16): each stock
series also gains a "pe" array aligned 1:1 with its bars — the week's
close divided by trailing-twelve-month diluted EPS from SEC EDGAR
companyfacts (us-gaap EarningsPerShareDiluted, USD/shares). The TTM
is point-in-time: a quarter counts only once its first filing was
public (its earliest `filed` date), so no week uses earnings
reported after it. Each quarter's VALUE comes from its ORIGINAL
filing, divided by the cumulative factor of the stock's splits that
occurred after that filing date (Yahoo split events). That
adjustment is not optional: Yahoo's closes are split-adjusted, so
an as-reported pre-split EPS divides into them wrongly — before
this fix, NVIDIA's full-history median P/E read 1.28. The
original-filing basis is the same one the scoreboard's EPS history
uses (update_finance.py): a filing's figures already reflect every
split on or before its filing date, so only later splits divide.
Q4 is derived where no standalone Q4 fact exists: the fiscal-year
annual minus the three standalone quarters inside that year, all on
the same adjusted basis. Annual-only filers (20-F) use the latest
filed annual EPS as the TTM — coarse, but honest. A week whose TTM
EPS is zero, negative or not yet knowable gets null: the chart's
P/E line breaks there rather than drawing a negative or invented
multiple. Benchmarks (index, gold, Bitcoin) get no pe — they have
no EPS. TSM is excluded by rule: its reported per-share basis (TWD
per ordinary share) does not match the listed ADR price. Any EDGAR
or split-history failure leaves the series without fresh pe (the
previous file's pe is carried over when the old bars are a strict
prefix of the new ones) — it never blocks or degrades the price
data.

Daily file (added 2026-11-16; full history since 2026-11-20): the
same run also writes finance-chart-daily.json — the same
instruments as DAILY bars over the same full history as the weekly
file (from 2000-01-01, or the instrument's own first trading day
where that is later), so the chart's Daily view can draw the same
gauges in their daily forms (200-day / 50-day averages, daily RSI,
20-day volume average) on every range the chart offers. (The daily
file originally carried only the last five years, which capped the
Daily view at the 5Y range; the window was widened to match the
weekly file's.) The page fetches it lazily, only when a
visitor first switches to Daily, so the weekly file stays the
page's normal load. Same honesty rules: only completed days (a day
counts once it is past, or once it is 21:00 UTC or later that day —
after the US close), bars with no close skipped, a failed instrument
keeps its previous daily series, and an instrument with neither
fresh nor previous daily data fails the daily write (the weekly
file, written first, is never held hostage to it). P/E arrays are
computed exactly as the weekly ones — the same point-in-time EDGAR
EPS timeline — at daily granularity: each day's close divided by
the TTM EPS knowable that day. Benchmarks get none; TSM stays
excluded by the same rule.

Authoritative fill and date-completeness guard (added 2026-11-25):
Johnny's rule is that the site's data must match what a visitor
sees on Yahoo / Schwab / Robinhood, with the exchange's official
history outranking an aggregator feed, and completeness meaning
every trading day present — a date set, not a bar count. The
count guard could not see a hole (a shrunken fetch ties the count
again as soon as the newest day lands), and on 2026-11-25 it very
nearly shipped one: Yahoo nulled SNDK's first three split-adjusted
trading days after its 8-for-1 split (2026-11-20, 11-23, 11-24 —
all real sessions in Nasdaq's official history) and only the
count dipping for a day caught it. So now: (1) every date the
feed timestamps but returns no bar for is filled from the
exchange's official history (Nasdaq for US-listed names, Coinbase
for BTC) before anything is judged; (2) a date guard beside the
count guard fails the run if any previously published date
vanishes, if any expected trading day inside the last 45 days is
missing from a series, or if a weekly series skips a week. A day
that cannot be filled fails loudly — the previous file stands.

Declared holds (added 2026-11-29, freshness Phase 3): one stale
series used to freeze every artifact the run produces — the
commit is all-or-nothing, so a single name whose source returned
nothing new (SNDK after its split, while Nasdaq had not yet
published the newest session's bar) discarded a whole night's
verified work, btc-state included. Now a guard problem that
belongs to ONE non-headline series whose new bars are identical
to the previous file's — the source simply returned nothing new,
and the previously committed data is intact, date for date and
value for value — becomes a declared hold instead of a refusal:
the series publishes its previous entry verbatim, the file gains
a "held" map naming the series, the date its data is verified
through, the guard's own reason, and the first night it was held,
and the verify step fails any lagging series that is NOT declared
there. Anything else still refuses exactly as before: a vanished
or shrunken series, a series whose data changed but is
incomplete, a headline series (SPX, IXIC, GOLD, BTC, VIX) in any
trouble, a shrinking universe.

Finalization discipline (added 2026-11-25): a bar is provisional
until its market's day has closed and settled — US equities at
the standing 21:00 UTC rule, futures at 23:00 UTC (after the
17:00 ET Globex close and the feed's finalization lag), Bitcoin
one hour after its UTC day ends. The 2026-11-24 build froze two
pre-final bars as final (BTC $59,815.43 vs the finalized
$59,747.77; GC=F $3,552.90 vs $3,561.90 — on final data GOLD's
Nov 24 buy dot never prints), because nothing ever revised them.
Now every run's revision check compares the fresh bars against
the previous file's and logs every changed bar; the dots are
recomputed from the latest bars each run, so a revised bar
revises its dot; provisional bars are named in the log; and a
previous file that cannot be read fails the run, because the
guards and the revision check both stand on it.

Failover fill (added 2026-12-01): the 2026-11-27→30 freeze proved
the fill above was not enough. It only fired for days Yahoo
timestamped but nulled, and it had no source at all for futures,
indexes or FX — so one unfilled bar (SNDK 2026-11-27, whose Nasdaq
bar had not posted yet on the night; the unfinalized 2026-11-30
futures bars) refused the all-or-nothing commit and froze every
series for days. Now: (1) after the build loop, a failover pass
attempts a fill for EVERY expected trading day still missing from
a series — the date guard's own consensus calendar, not just the
days the feed happened to timestamp; (2) futures, indexes, the
dollar and the euro gain a fill source (Stooq's daily history;
CBOE for the VIX, FRED for the 10-year yield) where before they
had none; (3) no filled bar ships on one source's say-so — an
equity fill from Nasdaq must agree with an independent close
for the same day (0.5%, the verify step's own ticker
tolerance) — Yahoo's own short-window answer (the long-range
response is the one that nulls split-restated days) or
Stooq's close — a
futures/index fill from Stooq must agree with its tracking ETF's
same-day return from Nasdaq within 1.5 points (the verify step's
own GOLD standard), the VIX and the euro must agree with FRED
when FRED has posted the day, and a fill with no available
cross-check does not ship — the hole stands for the guard, the
hold classifier and the next run, exactly as before; (4) every
fill is logged with its source and its cross-check, and the
published file carries a "filled" map naming each filled bar's
provenance, the same way "held" names a held series. A day the
feed both nulled AND stubbed (duplicate timestamps, one carrying
a provisional bar) is treated as suspect: a cross-checked fill
replaces the stub; an unfilled stub stands and is logged.

Indicator signals (added 2026-11-22): each daily series also gains
"buy" / "sell" arrays of ISO dates — Johnny's indicator, computed
from the daily bars, the P/E array and the VIX series in this same
run (see compute_indicator_signals below for the exact formula).
Benchmarks (SPX, IXIC, GOLD, BTC) have no earnings and no P/E, so
their signals use the remaining conditions; the VIX is an input,
never a target. Signals are a pure function of the bars and P/E
already in the file, recomputed in full each run — history never
repaints beyond what the underlying bars and P/E themselves do.

Score dots (added 2026-11-23): each daily series also gains a
"score_buys" array — the days the 100-point Buy Opportunity Score
reaches its strong tier (85 or higher) that are NOT already buy
days under the gate above: the union Johnny adopted on 2026-11-23,
the gate's dots and the score's dots side by side, sells untouched
(see compute_score_buy_days below for the exact point table). The
score is the graded-score study's V1 (2026-11-22), reproduced
exactly; the page draws these days as ringed dots beside the gate's
filled ones.

Earnings door and veto (added 2026-11-23): for Johnny's 19 stocks
only, the run also builds point-in-time earnings events from SEC
EDGAR companyfacts (see build_earnings_events below — the earnings
study's exact construction: every figure as first reported, an
event tradable only from the first trading day after its filing)
and applies the two rules Johnny adopted from that study: a
good-print buy door (B1) unioned with the gate, and a clean-print
sell veto (S4) that suppresses a sell episode whose latest print
is clean. The other series have no events in the study and are
untouched; the known blind spots stay blind — NBIS and TSM file
no usable quarterly facts, and JPM reports no gross margin, so
the veto can never fire on it.

Rotation veto (added 2026-11-23): for the same 19 stocks, the
run also builds each name's sector relative-strength regime
from Yahoo adjusted closes (sector ETF / SPX, the sell study's
exact construction — see the Rotation veto note above
compute_indicator_signals) and applies the R2 veto Johnny
adopted from sell study #2: a sell episode whose first day
falls in a sector rotating UP is suppressed whole. In the
study, 19 of the gate's 29 validation sell episodes on the 19
fired into strengthening sectors and those names rose a median
+82.3% over the following year; the veto removes that failure
mode and creates no sell signal of its own.

Market context (added 2026-11-23): the same run also writes
finance-context.json, built by market_context.py (imported
lazily at the end of main, so a context failure can never touch
the chart files): insider-buying clusters from SEC EDGAR
Form 4 filings, the share of this run's own universe trading
above its 200-day average, and the ICE BofA high-yield spread
from FRED. It is DATA ONLY — no signal reads it yet. It exists
so the next formula question can be studied against real
history instead of asserted.
"""

import bisect
import copy
import csv
import io
import json
import os
import sys
import time
from collections import deque
from datetime import date, datetime, timedelta, timezone

import requests

# (page key, Yahoo symbol, display name)
INSTRUMENTS = [
    ("SPX", "^GSPC", "S&P 500"),
    ("IXIC", "^IXIC", "Nasdaq Composite"),
    ("GOLD", "GC=F", "Gold"),
    ("BTC", "BTC-USD", "Bitcoin"),
    ("VIX", "^VIX", "VIX"),
    ("GOOGL", "GOOGL", "Alphabet / Google"),
    ("ASST", "ASST", "Strive (Asset Series)"),
    ("SATS", "SATS", "Strive SATS Preferred Stock"),
    ("CIFR", "CIFR", "Cipher Mining"),
    ("SPCX", "SPCX", "SpaceX"),
    ("NBIS", "NBIS", "Nebius Group"),
    ("IREN", "IREN", "Iris Energy"),
    ("AAOI", "AAOI", "Applied Optoelectronics"),
    ("NVDA", "NVDA", "NVIDIA"),
    ("AMD", "AMD", "AMD"),
    ("PLTR", "PLTR", "Palantir"),
    ("MU", "MU", "Micron Technology"),
    ("TSLA", "TSLA", "Tesla"),
    ("MSTR", "MSTR", "MicroStrategy / Strategy"),
    ("STRC", "STRC", "Strategy Stretch Preferred Stock"),
    ("TSM", "TSM", "Taiwan Semiconductor"),
    ("LLY", "LLY", "Eli Lilly"),
    ("WM", "WM", "Waste Management"),
    ("COST", "COST", "Costco"),
    ("JPM", "JPM", "JPMorgan Chase"),
    ("WMT", "WMT", "Walmart"),
    # Bloom Energy (added 2026-12-01, Johnny's ruling): joins the
    # covered universe so the Sustainability page's Bloom case can
    # point at its Finance chart ("See BE on its Finance chart").
    # A covered stock like any other — P/E attempted from EDGAR,
    # signals and score computed, fine rungs built — but not one
    # of the 19: EARNINGS_KEYS, the backtest set, the scoreboard
    # list and the alert watch list keep their own definitions
    # and do not gain it.
    ("BE", "BE", "Bloom Energy"),
    # Hims & Hers Health, Duolingo and Nautilus Biotechnology
    # (added 2026-12-02, Johnny's direct instruction — he named the
    # three tickers himself). Covered stocks like any other — full
    # weekly and daily history, P/E attempted from EDGAR, signals
    # and score computed, fine rungs built, latest dots carried —
    # but not among the 19: EARNINGS_KEYS, the backtest set, the
    # scoreboard list and the alert watch list keep their own
    # definitions and do not gain them. They belong to none of the
    # page's dropdown groups (not the 19, not Nasdaq-100, not the
    # futures band, not the congress wave); they stand as plain
    # series keys in finance-chart-data.json, where a page-side
    # group enumerating every built name can include them.
    ("HIMS", "HIMS", "Hims & Hers Health"),
    ("DUOL", "DUOL", "Duolingo"),
    ("NAUT", "NAUT", "Nautilus Biotechnology"),
    # Illumina (added 2026-12-05, Johnny's direct instruction:
    # "Add illumina stock to finance page"). A covered stock like
    # any other — full weekly and daily history, P/E attempted
    # from EDGAR, signals and score computed — but not one of
    # Johnny's stocks: EARNINGS_KEYS, the backtest set, the
    # scoreboard list and the alert watch list keep their own
    # definitions and do not gain it. It is NOT a Nasdaq-100
    # constituent (Nasdaq removed it in the index's December
    # 2024 annual reconstitution, effective 2024-12-23), so it
    # does not join NASDAQ100 below; in the page's dropdown its
    # home is the All stocks group (every built name, A-Z).
    ("ILMN", "ILMN", "Illumina"),
    # Vanguard Total Stock Market ETF (added 2026-12-05,
    # Johnny's direct instruction: "I need to add VTI stock
    # ticker to the finance page"). A covered instrument like
    # any other — full weekly and daily history, signals and
    # score computed — but not one of Johnny's stocks:
    # EARNINGS_KEYS, the backtest set, the scoreboard list and
    # the alert watch list keep their own definitions and do
    # not gain it. VTI is an ETF, not a company: it files no
    # EDGAR earnings-per-share record, so its P/E builds
    # honestly empty (the CNSWF/ANT rule — attempted, never
    # required, never estimated), and it is not a Nasdaq-100
    # constituent, so it does not join NASDAQ100 below; in the
    # page's dropdown its home is the All stocks group (every
    # built name, A-Z).
    ("VTI", "VTI", "Vanguard Total Stock Market ETF"),
    # Invesco QQQ Trust (added 2026-12-11, Johnny's direct
    # instruction: the backtest's Indexes framework is the five
    # headline benchmarks — SPX, IXIC, RUT, DOW and QQQ — and
    # QQQ was the one benchmark with no series here). A covered
    # instrument like VTI — full weekly and daily history,
    # signals and score computed, its dots backfilled across
    # the whole price history by this same run — but not one of
    # Johnny's stocks: EARNINGS_KEYS, the backtest set, the
    # scoreboard list and the alert watch list keep their own
    # definitions and do not gain it. QQQ is an ETF tracking
    # the Nasdaq-100, not a constituent of it: it files no
    # EDGAR earnings-per-share record of its own, so its P/E
    # builds honestly empty (the CNSWF/ANT rule — attempted,
    # never required, never estimated), and it does not join
    # NASDAQ100 below; in the page's dropdown its home is the
    # All stocks group (every built name, A-Z).
    ("QQQ", "QQQ", "Invesco QQQ Trust"),
    # Invesco NASDAQ-100 ETF (added 2026-12-30, Johnny's
    # direct instruction: "Add QQQM to Johnny's stocks").
    # QQQM is the lower-fee sibling of QQQ — the same
    # Nasdaq-100 index in a cheaper share class. A covered
    # instrument exactly like QQQ — full weekly and daily
    # history, signals and score computed — and one of
    # Johnny's stocks (the page's JOHNNYS_STOCKS group, on his
    # word later the same day). EARNINGS_KEYS, the backtest set, the
    # scoreboard list and the alert watch list keep their own
    # definitions and do not gain it. QQQM is an ETF tracking
    # the Nasdaq-100, not a constituent of it: it files no
    # EDGAR earnings-per-share record of its own, so its P/E
    # builds honestly empty (the CNSWF/ANT rule — attempted,
    # never required, never estimated), and it does not join
    # NASDAQ100 below; in the page's dropdown its home is the
    # All stocks group (every built name, A-Z). Its listed
    # history is honestly shorter than QQQ's: the fund
    # launched in October 2020, so its series begins then and
    # its long-window gauges stay empty until the history
    # earns them.
    ("QQQM", "QQQM", "Invesco NASDAQ-100 ETF"),
    # SharonAI Holdings (added 2026-12-09, through the
    # ticker-submission path: submitted and approved by Johnny
    # the same day, submission id 2 — the first name to travel
    # the full submit → approve → publish road). A plain
    # covered stock like any other — full weekly and daily
    # history as listed, P/E attempted from EDGAR, signals and
    # score computed — but not one of Johnny's stocks:
    # EARNINGS_KEYS, the backtest set, the scoreboard list and
    # the alert watch list keep their own definitions and do
    # not gain it. Its listed history is honestly short: the
    # company reached the Nasdaq in February 2026 (the former
    # Roth CH Holdings SPAC), so its series begins 2026-02-18
    # and its long-window gauges stay empty until the history
    # earns them. Not a Nasdaq-100 constituent, so it does not
    # join NASDAQ100 below; in the page's dropdown its home is
    # the All stocks group (every built name, A-Z).
    ("SHAZ", "SHAZ", "SharonAI Holdings"),
    # Soluna Holdings (added 2026-12-09, through the
    # ticker-submission path: submitted and approved by Johnny
    # the same day, submission id 3). A plain covered stock
    # like any other — full weekly and daily history, P/E
    # attempted from EDGAR, signals and score computed — but
    # not one of Johnny's stocks: EARNINGS_KEYS, the backtest
    # set, the scoreboard list and the alert watch list keep
    # their own definitions and do not gain it. Yahoo's series
    # reaches back to 1999, from the company's years as
    # Mechanical Technology (renamed Soluna Holdings in
    # October 2021, per its EDGAR record). Not a Nasdaq-100
    # constituent, so it does not join NASDAQ100 below; in
    # the page's dropdown its home is the All stocks group
    # (every built name, A-Z).
    ("SLNH", "SLNH", "Soluna Holdings"),
    # Constellation Software (added 2026-12-02, Johnny's direct
    # instruction; membership in Johnny's stocks added the same
    # day, Johnny's ruling: "this one is in Johnny's stock" —
    # "Yes — put CNSWF in Johnny's stocks"). A full member: the
    # scoreboard set, the alert watch list, the backtest set and
    # EARNINGS_KEYS all carry it, and it stands in the page's
    # Johnny's-stocks group. CNSWF is a foreign OTC name
    # (Constellation Software Inc., OTCQX), so no EDGAR P/E
    # exists for it — the builder attempts P/E, it does not
    # require it — and its earnings record is carried locally
    # from its SEDAR+ filings (see LOCAL_EARNINGS_FACTS below).
    ("CNSWF", "CNSWF", "Constellation Software"),
    # CoreWeave and Berkshire Hathaway B (membership added
    # 2026-12-02, Johnny's ruling: "Add both to Johnny's
    # stocks"). Both were already charted — CRWV as a Nasdaq-100
    # constituent, BRK.B as a Congress-wave name; carrying them
    # here, in the base list, is what makes them members: the
    # Nasdaq and Congress chart-only derivations below exclude
    # base keys, so both series lose their ndx/cgx flags and
    # take the full member treatment (scoreboard, watch list,
    # EARNINGS_KEYS, backtest). CRWV stays in the emitted
    # "nasdaq100" list (that list is every constituent); BRK.B
    # leaves the emitted "congress" list (that list is the
    # chart-only wave) — its politician trades still chart from
    # the filings data itself.
    ("CRWV", "CRWV", "CoreWeave"),
    ("BRK.B", "BRK-B", "Berkshire Hathaway"),
    # Anthropic (added 2026-12-02, Johnny's direct instruction:
    # "we need to add ANT to the finance page stocks") — a
    # covered name, NOT one of Johnny's stocks (Johnny's ruling,
    # 2026-12-06): the scoreboard set, the alert watch list, the
    # backtest set and EARNINGS_KEYS keep their own definitions
    # and do not carry it, and in the page's dropdown its home is
    # the All stocks group only. (An earlier version of this
    # comment read the coverage instruction as full membership;
    # that reading was wrong and is corrected.) ANT is a fresh IPO —
    # first trade 2026-11-19, nine trading days of history — so
    # its series carries the bars it has and no more, never
    # backfilled (the XLRE/XLC rule); doors that need long
    # windows simply do not fire until the history earns them.
    # Its EDGAR record exists (Anthropic, PBC) but its
    # companyfacts carry no us-gaap figures yet, so P/E and
    # earnings events build honestly empty until its filings
    # land — attempted, never required, never estimated.
    ("ANT", "ANT", "Anthropic"),
]

# The Nasdaq-100 constituents (ticker, display name) — Wikipedia's
# "List of NASDAQ-100 companies", as of 2026-10-22: 101 securities
# from 100 companies (Alphabet sits in the index twice, Class A and
# Class C). Eleven are already in INSTRUMENTS above (GOOGL, SPCX,
# NBIS, NVDA, AMD, PLTR, MU, TSLA, MSTR, COST, WMT) and keep their
# original series and names; the other 90 are appended as chart-only
# instruments whose page key is the ticker itself. When the index's
# membership changes (a December reconstitution, a mid-year swap),
# update this list: a dropped name simply stops being refreshed and
# leaves both dropdowns, a new name joins on the next run.
NASDAQ100 = [
    ("AAPL", "Apple"),
    ("ABNB", "Airbnb"),
    ("ADBE", "Adobe"),
    ("ADI", "Analog Devices"),
    ("ADP", "Automatic Data Processing"),
    ("ADSK", "Autodesk"),
    ("AEP", "American Electric Power"),
    ("ALAB", "Astera Labs"),
    ("ALNY", "Alnylam Pharmaceuticals"),
    ("AMAT", "Applied Materials"),
    ("AMD", "AMD"),
    ("AMGN", "Amgen"),
    ("AMZN", "Amazon"),
    ("APP", "AppLovin"),
    ("ARM", "Arm Holdings"),
    ("ASML", "ASML Holding"),
    ("AVGO", "Broadcom"),
    ("AXON", "Axon Enterprise"),
    ("BKNG", "Booking Holdings"),
    ("BKR", "Baker Hughes"),
    ("CCEP", "Coca-Cola Europacific Partners"),
    ("CDNS", "Cadence Design Systems"),
    ("CEG", "Constellation Energy"),
    ("CMCSA", "Comcast"),
    ("COST", "Costco"),
    ("CPRT", "Copart"),
    ("CRWD", "CrowdStrike"),
    ("CRWV", "CoreWeave"),
    ("CSCO", "Cisco"),
    ("CSX", "CSX"),
    ("CTAS", "Cintas"),
    ("DASH", "DoorDash"),
    ("DDOG", "Datadog"),
    ("DXCM", "DexCom"),
    ("EXC", "Exelon"),
    ("FANG", "Diamondback Energy"),
    ("FAST", "Fastenal"),
    ("FER", "Ferrovial"),
    ("FTNT", "Fortinet"),
    ("GEHC", "GE HealthCare"),
    ("GILD", "Gilead Sciences"),
    ("GOOG", "Alphabet Inc. (Class C)"),
    ("GOOGL", "Alphabet / Google"),
    ("HON", "Honeywell Technologies"),
    ("HONA", "Honeywell Aerospace"),
    ("IDXX", "Idexx Laboratories"),
    ("INTC", "Intel"),
    ("INTU", "Intuit"),
    ("ISRG", "Intuitive Surgical"),
    ("KDP", "Keurig Dr Pepper"),
    ("KLAC", "KLA"),
    ("LIN", "Linde"),
    ("LITE", "Lumentum"),
    ("LRCX", "Lam Research"),
    ("MAR", "Marriott International"),
    ("MCHP", "Microchip Technology"),
    ("MDLZ", "Mondelez International"),
    ("MELI", "Mercado Libre"),
    ("META", "Meta Platforms"),
    ("MNST", "Monster Beverage"),
    ("MPWR", "Monolithic Power Systems"),
    ("MRNA", "Moderna"),
    ("MRVL", "Marvell Technology"),
    ("MSFT", "Microsoft"),
    ("MSTR", "MicroStrategy / Strategy"),
    ("MU", "Micron Technology"),
    ("NBIS", "Nebius Group"),
    ("NFLX", "Netflix"),
    ("NVDA", "NVIDIA"),
    ("NXPI", "NXP Semiconductors"),
    ("ODFL", "Old Dominion Freight Line"),
    ("ORLY", "O'Reilly Automotive"),
    ("PANW", "Palo Alto Networks"),
    ("PAYX", "Paychex"),
    ("PCAR", "Paccar"),
    ("PDD", "PDD Holdings"),
    ("PEP", "PepsiCo"),
    ("PLTR", "Palantir"),
    ("PYPL", "PayPal"),
    ("QCOM", "Qualcomm"),
    ("REGN", "Regeneron Pharmaceuticals"),
    ("RKLB", "Rocket Lab"),
    ("ROP", "Roper Technologies"),
    ("ROST", "Ross Stores"),
    ("SBUX", "Starbucks"),
    ("SHOP", "Shopify"),
    ("SNDK", "Sandisk"),
    ("SNPS", "Synopsys"),
    ("SPCX", "SpaceX"),
    ("STX", "Seagate Technology"),
    ("TER", "Teradyne"),
    ("TMUS", "T-Mobile US"),
    ("TRI", "Thomson Reuters"),
    ("TSLA", "Tesla"),
    ("TTWO", "Take-Two Interactive"),
    ("TXN", "Texas Instruments"),
    ("VRTX", "Vertex Pharmaceuticals"),
    ("WDAY", "Workday"),
    ("WDC", "Western Digital"),
    ("WMT", "Walmart"),
    ("XEL", "Xcel Energy"),
]

_BASE_KEYS = {key for key, _symbol, _name in INSTRUMENTS}
# Chart-only instruments: Nasdaq-100 names not already carried above.
NDX_INSTRUMENTS = [(ticker, ticker, name) for ticker, name in NASDAQ100
                   if ticker not in _BASE_KEYS]
NDX_ONLY_KEYS = {key for key, _symbol, _name in NDX_INSTRUMENTS}

# Congress-traded instruments (Wave A, 2026-12-01, Johnny's ruling:
# "Heavy names first, long tail right behind"). The Politicians
# section's filings name 1,064 tickers in the trailing window; only
# about a hundred had a series here, so most disclosed trades could
# not be charted and the finders' rows for them stayed plain. These
# are the most-traded of the missing names — every ticker with 14
# or more filed trades in the window (48 candidates, 945 trades) — added
# as chart instruments exactly the way the Nasdaq-100 names are:
# full weekly and daily history, P/E attempted from EDGAR, signals
# and score computed, fine rungs built, Latest dots carried. They
# are flagged "cgx" in the output and listed as "congress", so the
# page keeps them out of Johnny's-stocks group (its Politicians'
# stocks group picks them up from the series themselves) and out
# of the scoreboard, the Stack runner and the backtest, whose sets
# keep their own definitions. The long tail (every other filed
# ticker) follows as Wave B on per-ticker files; this list is the
# heavy wave only. One candidate is NOT in the list: WBD (15 filed
# trades) — Warner Bros. Discovery's 2026 separation re-based the
# ticker in the aggregator feeds, which currently serve a single
# bar for it, so no verifiable history exists to admit today; it
# stays uncharted (its finder rows stay plain) until the feeds
# carry its history again. (page key, Yahoo symbol, display name)
CONGRESS_TRADED = [
    ("HD", "HD", "Home Depot"),
    ("PG", "PG", "Procter & Gamble"),
    ("IBM", "IBM", "IBM"),
    ("ACN", "ACN", "Accenture"),
    ("ABT", "ABT", "Abbott Laboratories"),
    ("UNH", "UNH", "UnitedHealth Group"),
    ("T", "T", "AT&T"),
    ("BRK.B", "BRK-B", "Berkshire Hathaway"),
    ("V", "V", "Visa"),
    ("CVX", "CVX", "Chevron"),
    ("JNJ", "JNJ", "Johnson & Johnson"),
    ("UBER", "UBER", "Uber"),
    ("BSX", "BSX", "Boston Scientific"),
    ("CRM", "CRM", "Salesforce"),
    ("GS", "GS", "Goldman Sachs"),
    ("VZ", "VZ", "Verizon"),
    ("NOW", "NOW", "ServiceNow"),
    ("TKNO", "TKNO", "Alpha Teknova"),
    ("TSCO", "TSCO", "Tractor Supply"),
    ("ETN", "ETN", "Eaton"),
    ("TTD", "TTD", "The Trade Desk"),
    ("CHRW", "CHRW", "C.H. Robinson"),
    ("MAYS", "MAYS", "J.W. Mays"),
    ("TDG", "TDG", "TransDigm Group"),
    ("BA", "BA", "Boeing"),
    ("C", "C", "Citigroup"),
    ("HUBB", "HUBB", "Hubbell"),
    ("ZTS", "ZTS", "Zoetis"),
    ("MCD", "MCD", "McDonald's"),
    ("ORCL", "ORCL", "Oracle"),
    ("STE", "STE", "STERIS"),
    ("WFC", "WFC", "Wells Fargo"),
    ("BRO", "BRO", "Brown & Brown"),
    ("CVS", "CVS", "CVS Health"),
    ("MLM", "MLM", "Martin Marietta"),
    ("VIK", "VIK", "Viking Holdings"),
    ("VRSK", "VRSK", "Verisk Analytics"),
    ("CARR", "CARR", "Carrier Global"),
    ("ENTG", "ENTG", "Entegris"),
    ("FLEX", "FLEX", "Flex"),
    ("LTH", "LTH", "Life Time Group"),
    ("MIDD", "MIDD", "Middleby"),
    ("MRK", "MRK", "Merck"),
    ("NEE", "NEE", "NextEra Energy"),
    ("PFE", "PFE", "Pfizer"),
    ("SCI", "SCI", "Service Corporation International"),
    ("WAB", "WAB", "Wabtec"),
]
CONGRESS_INSTRUMENTS = [(key, symbol, name)
                        for key, symbol, name in CONGRESS_TRADED
                        if key not in _BASE_KEYS
                        and key not in NDX_ONLY_KEYS]
CONGRESS_ONLY_KEYS = {key for key, _symbol, _name
                      in CONGRESS_INSTRUMENTS}

# The Market/Futures band's own instruments (pass 2, 2026-11-22):
# the strip at the top of the Finance page became the chart's
# selector, so every cell needs a real series behind it. Keys match
# the band's instrument ids on the page (the page maps its cell ids
# to these keys). None of them has earnings, so none gets a P/E —
# the indicator treats them with the 40%-drawdown stand-in leg,
# exactly like SPX/IXIC/GOLD/BTC. They join the chart and the
# Latest-dots universe only: never the Scoreboard or Drill Down,
# which stay Johnny's 19 stocks (the page keeps them out of its
# stock dropdown via the "band" flag written on each entry).
BAND_INSTRUMENTS = [
    ("DOW", "^DJI", "Dow Jones Industrial Average"),
    ("RUT", "^RUT", "Russell 2000"),
    ("TNX", "^TNX", "10-Year Treasury Yield"),
    ("DOLLAR", "DX-Y.NYB", "US Dollar Index"),
    ("EURO", "EURUSD=X", "Euro (EUR/USD)"),
    ("SILVER", "SI=F", "Silver"),
    ("COPPER", "HG=F", "Copper"),
    ("OIL", "CL=F", "Oil (WTI crude)"),
    ("BRENT", "BZ=F", "Brent Crude"),
    ("NATGAS", "NG=F", "Natural Gas"),
    ("CORN", "ZC=F", "Corn"),
    ("WHEAT", "ZW=F", "Wheat"),
]
BAND_KEYS = {key for key, _symbol, _name in BAND_INSTRUMENTS}
ALL_INSTRUMENTS = INSTRUMENTS + NDX_INSTRUMENTS \
    + CONGRESS_INSTRUMENTS + BAND_INSTRUMENTS

# --- Member-submitted tickers (2026-12-10, the hands-free ruling) --
# A member submits a ticker on the Finance page; Johnny approves
# it in the Admin tab; from there NO hand touches it again. The
# submission part of this builder's universe is therefore never a
# hand-edited list: it derives, at the top of every run, from two
# automatic sources, unioned —
#   1. the comments Worker's approved-symbols feed, which reads
#      the ticker_submissions table itself (every status =
#      'approved' row: the table is the record of what Johnny
#      approved), and
#   2. this builder's own previous output: a series flagged
#      "sub" there stays in the universe even if the feed is
#      unreachable tonight, so a published submission can never
#      fall out of the file because a read failed.
# A feed failure logs loudly and only delays a BRAND-NEW approval
# to the next run; it never fails the run and never drops a
# series. A derived instrument joins the chart universe only —
# never the Scoreboard, Johnny's membership list, the backtest
# set, or the alert watch list, the same rule every covered
# addition follows. Its output series carries the "sub" flag
# (bookkeeping only; the page reads it as a plain covered stock).
SUBMISSIONS_FEED_URL = ("https://comments.johnbryantoneal.workers.dev"
                        "/tickers/approved-symbols")
SUB_ONLY_KEYS = set()
_KEY_ALPHABET = set("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-")


def yahoo_symbol_for_key(key):
    # The site's own convention, inverted: the comments Worker's
    # tickerSiteKey maps Yahoo's BRK-B to the site's BRK.B, and a
    # submission's stored symbol is the site key — so Yahoo's
    # form restores the dash.
    return key.replace(".", "-")


def submission_instruments(previous):
    """[(key, yahoo_symbol, name)] for approved member tickers,
    derived as described above. `previous` is the previous weekly
    file's series dict (already loaded by main)."""
    found = {}
    try:
        resp = requests.get(
            SUBMISSIONS_FEED_URL,
            headers={"X-Comments-Request": "1",
                     "User-Agent": HEADERS["User-Agent"]},
            timeout=20)
        resp.raise_for_status()
        rows = (resp.json() or {}).get("symbols") or []
        for row in rows:
            key = str((row or {}).get("symbol") or "").strip().upper()
            if not (1 <= len(key) <= 12) or \
                    any(c not in _KEY_ALPHABET for c in key) or \
                    not key[0].isalnum():
                log("  submissions feed: skipping malformed "
                    "row %r" % (row,))
                continue
            name = str((row or {}).get("name") or "").strip() or key
            found[key] = (key, yahoo_symbol_for_key(key), name)
    except Exception as exc:
        log("SUBMISSIONS FEED FAILED (%s) — a brand-new approval "
            "waits for the next run; every published submission "
            "series carries on from the previous file." % exc)
    for key, series in (previous or {}).items():
        if isinstance(series, dict) and series.get("sub") \
                and key not in found:
            found[key] = (key,
                          series.get("symbol") or
                          yahoo_symbol_for_key(key),
                          series.get("name") or key)
    known = {k for k, _s, _n in ALL_INSTRUMENTS}
    return [found[key] for key in sorted(found) if key not in known]

OUT_FILE = "finance-chart-data.json"
DAILY_OUT_FILE = "finance-chart-daily.json"
FIRST_OUT_FILE = "finance-chart-first.json"
# The first-paint file carries SPX daily bars from this date: enough
# for the chart's opening Daily · 5Y view (1,260 bars) plus the
# lookback the 200-day line needs at the window's first bar.
FIRST_FILE_CUTOFF = "2017-01-01"
HEADERS = {"User-Agent": "Mozilla/5.0 (onealjb93.github.io chart updater)"}
HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]
START = date(2000, 1, 1)

# --- P/E from SEC EDGAR (see the module docstring) ---
# The SEC's declared UA shape is a person's name + email; the old
# domain-first UA was 403'd as an undeclared automated tool (proven
# 2026-11-16 in the fundamentals pipeline fix).
EDGAR_HEADERS = {"User-Agent": "Johnny O'Neal johnny-website@muse.ai",
                 "Accept": "application/json"}
EDGAR_TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"
EDGAR_FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK%s.json"
# Johnny's two preferreds (added 2026-11-23): Strategy's STRC
# (Variable Rate Series A Perpetual Stretch Preferred, listed
# 2025-07-30) and Strive's SATS (15.00% Series A Perpetual SATS
# Preferred, listed 2026-10-20). A preferred carries no earnings
# of its own — in EDGAR's ticker map each preferred resolves to
# its issuer's common-stock CIK (STRC to Strategy's, SATS to
# Strive's) — so no P/E is ever built for them and their signals
# run in the no-PEG class, exactly like the benchmarks and the
# band: the main door and the sell rule drop the PEG leg, the
# -40% stand-in door does not apply (that door exists for
# ordinary stocks whose PEG fails to compute; here PEG never
# applies), and the quality door, the B1 door and the S4 veto,
# which all read earnings or PEG, can never fire. Their histories
# (hundreds of bars for STRC, weeks for SATS) are far short of
# the 1,000 closes the 200-week average needs, so that leg stays
# undefined and the gate cannot fire yet — the same honest state
# ASST sits in today.
PREFERRED_KEYS = {"STRC", "SATS"}
BENCHMARK_KEYS = {"SPX", "IXIC", "GOLD", "BTC", "VIX"} | BAND_KEYS \
    | PREFERRED_KEYS  # no EPS exists
# The headline keys (mirrors HEADLINE_KEYS in verify_market_data.py):
# the series the whole file is judged by. A headline series may
# NEVER be declared held (see classify_daily_problems) — its
# failure kills the run, exactly as before decoupling.
HEADLINE_KEYS = {"SPX", "IXIC", "GOLD", "BTC", "VIX"}
PE_EXCLUDE = {"TSM"}  # reported per-share basis != listed ADR price


def log(msg):
    print(msg, flush=True)


def week_friday(d):
    """The Friday of the week a Yahoo weekly bar belongs to.

    Yahoo timestamps a weekly bar at the START of its week, but not on
    a consistent day: most series use Monday, the indexes and several
    stocks use the Saturday before (Sat 2026-11-07 carries the week
    ending Fri 2026-11-13 — verified against daily bars). The Friday
    is therefore the next Friday on or after the timestamp, never the
    one before it: (4 - weekday) mod 7 days ahead.
    """
    return d + timedelta(days=(4 - d.weekday()) % 7)


def last_completed_friday(today, now_utc):
    """Most recent Friday whose trading week is finished.

    A Friday counts once it is past, or — for an evening workflow run —
    once it is 21:00 UTC or later that day (after the US close).
    """
    this_fri = week_friday(today)
    if this_fri < today:
        return this_fri
    if this_fri == today and now_utc.hour >= 21:
        return today
    return this_fri - timedelta(days=7)


def fetch_yahoo(symbol, period1, period2):
    """Weekly OHLCV bars: list of [friday_iso, o, h, l, c, v], oldest first."""
    last_exc = None
    for host in HOSTS:
        url = "https://%s/v8/finance/chart/%s" % (host, symbol)
        try:
            resp = requests.get(
                url,
                params={"period1": period1, "period2": period2,
                        "interval": "1wk", "events": "div,split"},
                headers=HEADERS,
                timeout=30,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:  # try the mirror host before giving up
            last_exc = exc
            continue
        result = (data.get("chart") or {}).get("result") or []
        if not result:
            err = (data.get("chart") or {}).get("error") or {}
            raise ValueError("no chart result: %s" % err)
        quote = result[0].get("indicators", {}).get("quote", [{}])[0]
        stamps = result[0].get("timestamp") or []
        opens = quote.get("open") or []
        highs = quote.get("high") or []
        lows = quote.get("low") or []
        closes = quote.get("close") or []
        vols = quote.get("volume") or []
        by_friday = {}
        for i, ts in enumerate(stamps):
            close = closes[i] if i < len(closes) else None
            if close is None or close <= 0:
                continue  # no close, no bar (the forming week lands here)
            def num(arr):
                v = arr[i] if i < len(arr) else None
                return float(v) if v is not None else float(close)
            d = datetime.fromtimestamp(ts, tz=timezone.utc).date()
            fri = week_friday(d).isoformat()
            vol = vols[i] if i < len(vols) and vols[i] is not None else 0
            by_friday[fri] = [fri, round(num(opens), 4), round(num(highs), 4),
                              round(num(lows), 4), round(float(close), 4),
                              int(vol)]
        # Malformed-bar discipline (2026-12-02; see _bar_sane):
        # a disordered bar inside the judged window is never
        # emitted — the missing week is the date guards' and
        # the primary weekly fill's to judge. Deep-history
        # spliced bars stand as the published record.
        fridays = sorted(by_friday)
        for fri in fridays[-MALFORMED_WINDOW:]:
            bar = by_friday[fri]
            if not _bar_sane(bar):
                del by_friday[fri]
                log("  MALFORMED weekly bar for %s %s dropped "
                    "(o %s h %s l %s c %s) — the week is missing "
                    "for the guards to judge"
                    % (symbol, fri, bar[1], bar[2], bar[3],
                       bar[4]))
        return [by_friday[k] for k in sorted(by_friday)]
    raise last_exc if last_exc else ValueError("no host answered")


def last_completed_day(today, now_utc):
    """Most recent day whose trading is finished.

    A day counts once it is past, or — for an evening workflow run —
    once it is 21:00 UTC or later that day (after the US close). The
    daily analogue of last_completed_friday above.
    """
    if now_utc.hour >= 21:
        return today
    return today - timedelta(days=1)


# NYSE full-day closures, mirroring the calendar the verify gate
# (verify_market_data.py) judges against — the two tables must
# agree, or the session cap below and the gate's expected session
# part ways. Early closes still trade, so only full closures
# belong here.
NYSE_HOLIDAYS = {
    2025: ["01-01", "01-20", "02-17", "04-18", "05-26", "06-19",
           "07-04", "09-01", "11-27", "12-25"],
    2026: ["01-01", "01-19", "02-16", "04-03", "05-25", "06-19",
           "07-03", "09-07", "11-26", "12-25"],
    2027: ["01-01", "01-18", "02-15", "03-26", "05-31", "06-18",
           "07-05", "09-06", "11-25", "12-24"],
    2028: ["01-17", "02-21", "04-14", "05-29", "06-19", "07-04",
           "09-04", "11-23", "12-25"],
}
_HOLIDAY_SET = {("%d-%s" % (y, md)) for y, mds in NYSE_HOLIDAYS.items()
                for md in mds}


def _is_session(day):
    return day.weekday() < 5 and day.isoformat() not in _HOLIDAY_SET


def last_completed_session_day(today, now_utc):
    """The last completed NYSE session on or before
    last_completed_day — the daily file's session cap.

    The calendar rule above counts a day once its evening run
    hour passes, session or not. Markets that trade on a US
    holiday (FX above all) therefore hand the build a bar dated
    the holiday itself: on the 2026-12-25 runs Yahoo served a
    Christmas-Day EURUSD=X bar with a live close, the calendar
    clip admitted it, and the verify gate refused the whole
    publish — EURO ending 2026-12-25 against the last completed
    session 2026-12-24, a future bar. A session-bound series may
    never carry a bar past the last completed session (that is
    the gate's contract, and the gate stays as strict as it is),
    so the cap is applied at ingestion in the daily build: the
    bar never enters the series. BTC is exempt — it trades every
    calendar day and keeps the calendar rule, exactly as the
    gate judges it.
    """
    day = last_completed_day(today, now_utc)
    while not _is_session(day):
        day -= timedelta(days=1)
    return day


def years_ago(d, years):
    """The same calendar date `years` earlier (Feb 29 -> Feb 28)."""
    try:
        return d.replace(year=d.year - years)
    except ValueError:
        return d.replace(year=d.year - years, day=28)


def fetch_yahoo_daily(symbol, period1, period2):
    """Daily OHLCV bars: list of [iso_date, o, h, l, c, v], oldest first."""
    bars, _holes = fetch_yahoo_daily_holed(symbol, period1, period2)
    return bars


# The judged window for the malformed-bar discipline: the
# verify gate checks OHLC sanity on a series' last 30 bars,
# and the builders clip a few still-forming bars off the tail
# before publishing, so the builders judge the last 45 fetched
# bars — the gate's window plus clip slack. Bars deeper than
# the window are the feed's settled record: Yahoo's deep
# futures and FX history carries spliced bars no source can
# refill (the early-2000s grain rows whose open/high/low sit
# on one print while the close is the settlement), the
# published archive carries them, and the no-vanished guard
# defends them — dropping them would shrink settled history
# to satisfy a check that has never judged them.
MALFORMED_WINDOW = 45


def _bar_sane(bar):
    """OHLC sanity — the verify step's own predicate, applied at
    the source over the judged window (MALFORMED_WINDOW):
    positive prices, low at or below both open and close,
    high at or above both (the gate's 0.15% tolerance on each
    side), low at or below high. A bar that fails it inside
    the window is malformed: its fields were snapshotted at
    different moments and no real session traded it. The
    recurring case is the still-forming current-day bar — on
    2026-12-02 the feed served BRENT (BZ=F) with low 94.45
    above open 91.80 and CARR with low 53.75 above open
    53.65, and every run that day died at the verify gate
    over those two bars. Inside the window a malformed bar
    is never emitted: the day is treated as a hole, and the
    pipeline's own failover fill (the exchange's official
    history, cross-checked) and the completeness guard judge
    it, exactly as they judge a nulled bar. Nothing is
    clamped or synthesized — a day no clean source can fill
    stays absent and the guard says so."""
    o, h, l, c = bar[1], bar[2], bar[3], bar[4]
    return (c > 0 and l > 0
            and l <= min(o, c) * 1.0015
            and max(o, c) <= h * 1.0015
            and l <= h)


def fetch_yahoo_daily_holed(symbol, period1, period2):
    """Daily bars plus the dates Yahoo nulled: (bars, hole_dates).

    Yahoo timestamps a daily bar on its trading day (midnight or the
    open in exchange time — both land on the same UTC date for the
    US-listed instruments this pipeline carries), so the bar's own
    date needs no Friday mapping. Bars with no close are skipped;
    a missing open/high/low falls back to that bar's close; a
    missing volume is 0 — the same conventions as the weekly fetch.

    A timestamp whose close came back null (or non-positive) is
    ALSO returned in hole_dates: the feed is saying "a row exists
    for this day but carries no data". That is the SNDK failure of
    2026-11-25 — Yahoo nulled the first three split-adjusted
    trading days after SanDisk's 8-for-1 split while every other
    series traded normally. The caller fills each hole from the
    exchange's official history (fill_daily_holes below) before
    the guards run; a still-forming current day lands here too
    and is filtered out by the caller's through-date.

    A timestamp whose bar is malformed (disordered OHLC inside
    the judged window — see _bar_sane) is returned in
    hole_dates the same way: the feed carried a row for the
    day, but no usable bar.
    """
    last_exc = None
    for host in HOSTS:
        url = "https://%s/v8/finance/chart/%s" % (host, symbol)
        try:
            resp = requests.get(
                url,
                params={"period1": period1, "period2": period2,
                        "interval": "1d", "events": "div,split"},
                headers=HEADERS,
                timeout=30,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:  # try the mirror host before giving up
            last_exc = exc
            continue
        result = (data.get("chart") or {}).get("result") or []
        if not result:
            err = (data.get("chart") or {}).get("error") or {}
            raise ValueError("no chart result: %s" % err)
        quote = result[0].get("indicators", {}).get("quote", [{}])[0]
        stamps = result[0].get("timestamp") or []
        opens = quote.get("open") or []
        highs = quote.get("high") or []
        lows = quote.get("low") or []
        closes = quote.get("close") or []
        vols = quote.get("volume") or []
        by_date = {}
        holes = set()
        for i, ts in enumerate(stamps):
            d = datetime.fromtimestamp(ts, tz=timezone.utc).date().isoformat()
            close = closes[i] if i < len(closes) else None
            if close is None or close <= 0:
                holes.add(d)  # a row exists but carries no bar
                continue
            def num(arr):
                v = arr[i] if i < len(arr) else None
                return float(v) if v is not None else float(close)
            vol = vols[i] if i < len(vols) and vols[i] is not None else 0
            by_date[d] = [d, round(num(opens), 4), round(num(highs), 4),
                          round(num(lows), 4), round(float(close), 4),
                          int(vol)]
        # Malformed-bar discipline (2026-12-02; see _bar_sane):
        # a disordered bar inside the judged window is never
        # emitted — its date joins the holes, and the failover
        # fill and the completeness guard judge it exactly as
        # they judge a nulled bar. Deep-history bars stand as
        # the feed's settled record (see _bar_sane).
        dates = sorted(by_date)
        for d in dates[-MALFORMED_WINDOW:]:
            bar = by_date[d]
            if not _bar_sane(bar):
                del by_date[d]
                holes.add(d)
                log("  MALFORMED bar for %s %s dropped "
                    "(o %s h %s l %s c %s) — the day is a "
                    "hole for the failover fill to judge"
                    % (symbol, d, bar[1], bar[2], bar[3],
                       bar[4]))
        return [by_date[k] for k in sorted(by_date)], sorted(holes)
    raise last_exc if last_exc else ValueError("no host answered")


# --- Authoritative fill (2026-11-25) ---------------------------------
# Johnny's rule: the site's market data must match what a visitor
# sees on the top platforms, and the exchange's official history
# outranks an aggregator feed when they disagree. When Yahoo
# returns a null bar for a day that really traded, the bar is
# filled from the exchange's own published history BEFORE the
# guards run — Nasdaq's official historical-data API for US-listed
# stocks and ETFs (it serves NYSE-listed names too), Coinbase's
# exchange API for BTC-USD. A day neither source can fill stays
# missing and the date-completeness guard fails the run loudly:
# a loud failure beats silently-wrong data, always.
NASDAQ_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                  "AppleWebKit/537.36 (KHTML, like Gecko) "
                  "Chrome/120.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
}


def _nasdaq_num(text):
    """'$1,234.56' / '123,456,789' / 'N/A' -> float, or None."""
    if text is None:
        return None
    t = str(text).replace("$", "").replace(",", "").strip()
    if not t or t.upper() in ("N/A", "NA", "--"):
        return None
    try:
        return float(t)
    except ValueError:
        return None


def fetch_nasdaq_daily(symbol, first_iso, last_iso):
    """Nasdaq official daily bars for one US-listed symbol:
    {iso_date: [iso_date, o, h, l, c, v]} over the window.

    Nasdaq's published history is split-adjusted on the same
    basis as the feed's (verified 2026-11-25: its SNDK rows
    around the 8-for-1 split match the published file's bars,
    and its 2026-11-24 row is the bar the guard defended), so a
    filled bar sits consistently beside its feed-built neighbours.
    Raises on any failure — the caller treats that as "cannot
    fill", never as an empty history.
    """
    out = {}
    for assetclass in ("stocks", "etf"):
        url = "https://api.nasdaq.com/api/quote/%s/historical" % symbol
        resp = requests.get(
            url,
            params={"assetclass": assetclass, "fromdate": first_iso,
                    "todate": last_iso, "limit": "9999"},
            headers=NASDAQ_HEADERS, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        rows = (((data or {}).get("data") or {}).get("tradesTable")
                or {}).get("rows") or []
        for row in rows:
            try:
                d = datetime.strptime(row.get("date") or "",
                                      "%m/%d/%Y").date().isoformat()
            except ValueError:
                continue
            close = _nasdaq_num(row.get("close"))
            if close is None or close <= 0:
                continue
            open_ = _nasdaq_num(row.get("open"))
            high = _nasdaq_num(row.get("high"))
            low = _nasdaq_num(row.get("low"))
            vol = _nasdaq_num(row.get("volume"))
            out[d] = [d,
                      round(open_ if open_ is not None else close, 4),
                      round(high if high is not None else close, 4),
                      round(low if low is not None else close, 4),
                      round(close, 4),
                      int(vol) if vol is not None else 0]
        if out:
            return out
    return out


def fetch_coinbase_btc_daily(first_iso, last_iso):
    """BTC-USD daily bars from the Coinbase exchange API:
    {iso_date: [iso_date, o, h, l, c, v]} over the window.
    Coinbase candles are [epoch, low, high, open, close, volume]
    with volume in BTC; the feed's BTC volume convention is the
    same base-unit volume, so a filled bar is consistent."""
    out = {}
    start = date.fromisoformat(first_iso)
    end = date.fromisoformat(last_iso)
    while start <= end:
        chunk_end = min(start + timedelta(days=250), end)
        resp = requests.get(
            "https://api.exchange.coinbase.com/products/BTC-USD/candles",
            params={"granularity": "86400",
                    "start": start.isoformat(),
                    "end": (chunk_end + timedelta(days=1)).isoformat()},
            headers={"User-Agent": HEADERS["User-Agent"],
                     "Accept": "application/json"},
            timeout=30)
        resp.raise_for_status()
        for row in resp.json():
            ts, low, high, open_, close, vol = row[:6]
            d = datetime.fromtimestamp(ts, tz=timezone.utc).date().isoformat()
            if close is None or float(close) <= 0:
                continue
            out[d] = [d, round(float(open_), 4), round(float(high), 4),
                      round(float(low), 4), round(float(close), 4),
                      int(float(vol))]
        start = chunk_end + timedelta(days=1)
    return out


# --- Failover sources (2026-12-01) --------------------------------
# Stooq publishes free daily history in one CSV shape for US
# listings (split-adjusted, the feed's own basis), futures,
# indexes and FX. It is this pipeline's second aggregator: the
# cross-check every Nasdaq fill must pass, and the fill source
# for the instruments that have no exchange-official daily
# source. CBOE publishes the VIX itself; FRED (the Federal
# Reserve's database) publishes the 10-year par yield (DGS10),
# the euro reference rate (DEXUSEU) and the index closes the
# verify step already trusts. A filled bar is admitted only
# when an independent source agrees with it (see
# _failover_candidate); a fill with no available cross-check
# does not ship.

STOOQ_SYMBOLS = {
    "GC=F": "gc.f", "SI=F": "si.f", "HG=F": "hg.f",
    "CL=F": "cl.f", "BZ=F": "br.f", "NG=F": "ng.f",
    "ZC=F": "c.f", "ZW=F": "w.f",
    "^GSPC": "^spx", "^DJI": "^dji", "^RUT": "^rut",
    "^VIX": "^vix", "^TNX": "^tnx", "DX-Y.NYB": "dx.f",
    "EURUSD=X": "eurusd",
}

# The tracking ETF whose same-day return cross-checks a Stooq
# fill — the verify step's GOLD-vs-GLD construction, generalised
# (Nasdaq official history supplies the ETF's bars).
RETURN_CHECK_ETF = {
    "GOLD": "GLD", "SILVER": "SLV", "COPPER": "CPER",
    "OIL": "USO", "BRENT": "BNO", "NATGAS": "UNG",
    "CORN": "CORN", "WHEAT": "WEAT", "DOLLAR": "UUP",
    "SPX": "SPY", "IXIC": "QQQ", "DOW": "DIA", "RUT": "IWM",
}

# Every bar this run filled, with its provenance:
# {"key", "date", "source", "check", "close"}. main() publishes
# it as the daily file's "filled" map (a clean night writes no
# key, exactly like "held").
FILLS = []

_STOOQ_CACHE = {}
_FRED_CACHE = {}
_CBOE_CACHE = {}
_CBOE_DAILY_CACHE = {}
_NASDAQ_CACHE = {}


def _is_us_listed(symbol):
    return symbol.isalpha() or ("." in symbol and "=" not in symbol
                                and "-" not in symbol
                                and "^" not in symbol)


def fetch_stooq_daily(symbol):
    """Stooq daily bars for one instrument (Yahoo symbol in):
    {iso_date: [iso_date, o, h, l, c, v]}. Raises on any failure
    — a JavaScript challenge page, a non-CSV body, an empty
    table — so the caller treats Stooq as unreachable, never as
    an empty history."""
    stooq = STOOQ_SYMBOLS.get(symbol)
    if stooq is None:
        if _is_us_listed(symbol):
            stooq = symbol.lower() + ".us"
        else:
            raise ValueError("no Stooq symbol for %s" % symbol)
    if stooq in _STOOQ_CACHE:
        return _STOOQ_CACHE[stooq]
    resp = requests.get("https://stooq.com/q/d/l/",
                        params={"s": stooq, "i": "d"},
                        headers=NASDAQ_HEADERS, timeout=30)
    resp.raise_for_status()
    text = resp.text or ""
    if not text.startswith("Date,"):
        raise ValueError("Stooq answered a non-CSV body for %s"
                         % stooq)
    out = {}
    for row in csv.DictReader(io.StringIO(text)):
        try:
            d = (row.get("Date") or "").strip()
            close = float(row.get("Close") or "")
            if not d or close <= 0:
                continue

            def _f(name):
                v = row.get(name)
                return float(v) if v not in (None, "", "null") \
                    else close

            vol = row.get("Volume")
            out[d] = [d, round(_f("Open"), 4), round(_f("High"), 4),
                      round(_f("Low"), 4), round(close, 4),
                      int(float(vol)) if vol not in (None, "",
                                                    "null") else 0]
        except (ValueError, TypeError):
            continue
    if not out:
        raise ValueError("Stooq returned no bars for %s" % stooq)
    _STOOQ_CACHE[stooq] = out
    return out


def fetch_cboe_daily(symbol):
    """CBOE delayed-quotes daily bars for one US-listed
    symbol: {iso_date: [iso_date, o, h, l, c, v]} — the full
    published history in one response.

    Added 2026-12-18, when Nasdaq's API went unreachable
    from the pipeline's runner (its edge resets or stalls
    every request shape from that egress while answering
    normally elsewhere) and Stooq stood behind a JavaScript
    wall: the failover chain for US-listed names was left
    with no living source, and on 2026-12-17 a night when
    Yahoo's long-range response lagged the newest session
    ended with ~70 series unfilled and the date guard
    refusing the publish. CBOE — the exchange group whose
    published histories already fill the VIX here and back
    the verify step's SPX/VIX legs — republishes the
    consolidated tape's daily bars for every US listing,
    keyless; its CDN demands a Referer header (without it
    the answer is 403) and redirects cdn.cboe.com to
    cdn-api.cboe.com. Calibration on the day it was wired:
    MLM 2026-12-17 close 537.23 against Yahoo's 537.2300.
    Raises on any failure — a 403, a challenge page, an
    empty table — so the caller treats CBOE as unreachable,
    never as an empty history."""
    if symbol in _CBOE_DAILY_CACHE:
        return _CBOE_DAILY_CACHE[symbol]
    resp = requests.get(
        "https://cdn.cboe.com/api/global/delayed_quotes/"
        "charts/historical/%s.json" % symbol,
        headers={"User-Agent": HEADERS["User-Agent"],
                 "Accept": "application/json",
                 "Referer": "https://www.cboe.com/"},
        timeout=30)
    resp.raise_for_status()
    data = resp.json()
    out = {}
    for row in (data or {}).get("data") or []:
        try:
            d = str(row["date"])[:10]
            close = float(row["close"])
            if close <= 0:
                continue
            open_ = float(row.get("open") or close)
            high = float(row.get("high") or close)
            low = float(row.get("low") or close)
            vol = row.get("volume")
            out[d] = [d, round(open_, 4), round(high, 4),
                      round(low, 4), round(close, 4),
                      int(float(vol)) if vol is not None else 0]
        except (KeyError, TypeError, ValueError):
            continue
    if not out:
        raise ValueError("CBOE history empty for %s" % symbol)
    _CBOE_DAILY_CACHE[symbol] = out
    return out


def fetch_fred_daily(series_id):
    """FRED daily values {iso_date: float} (fredgraph CSV, the
    same endpoint the verify step reads). Raises on failure."""
    if series_id in _FRED_CACHE:
        return _FRED_CACHE[series_id]
    cosd = (date.today() - timedelta(days=400)).isoformat()
    resp = requests.get(
        "https://fred.stlouisfed.org/graph/fredgraph.csv",
        params={"id": series_id, "cosd": cosd},
        headers=HEADERS, timeout=30)
    resp.raise_for_status()
    out = {}
    for row in csv.reader(io.StringIO(resp.text)):
        if len(row) == 2 and row[1] not in (".", ""):
            try:
                out[row[0]] = float(row[1])
            except ValueError:
                pass
    if not out:
        raise ValueError("FRED returned no values for %s"
                         % series_id)
    _FRED_CACHE[series_id] = out
    return out


def fetch_cboe_vix_daily():
    """CBOE's own VIX daily bars {iso_date: [iso, o, h, l, c, 0]}
    — the VIX is CBOE's index and this is its publisher's
    history (the verify step reads the same file for closes)."""
    if "VIX" in _CBOE_CACHE:
        return _CBOE_CACHE["VIX"]
    resp = requests.get(
        "https://cdn.cboe.com/api/global/us_indices/daily_prices/"
        "VIX_History.csv", headers=HEADERS, timeout=30)
    resp.raise_for_status()
    rows = [r for r in csv.reader(io.StringIO(resp.text)) if r]
    head = [c.strip().upper() for c in rows[0]]
    idx = {name: head.index(name)
           for name in ("OPEN", "HIGH", "LOW", "CLOSE")
           if name in head}
    if len(idx) < 4:
        raise ValueError("CBOE VIX history has an unexpected "
                         "header: %s" % head)
    out = {}
    for row in rows[1:]:
        try:
            d = datetime.strptime(row[0].strip(),
                                  "%m/%d/%Y").date().isoformat()
            vals = [float(row[idx[n]])
                    for n in ("OPEN", "HIGH", "LOW", "CLOSE")]
            if vals[3] <= 0:
                continue
            out[d] = [d] + [round(v, 4) for v in vals] + [0]
        except (ValueError, IndexError):
            continue
    if not out:
        raise ValueError("CBOE returned no VIX bars")
    _CBOE_CACHE["VIX"] = out
    return out


def fetch_nasdaq_index_daily(symbol, first_iso, last_iso):
    """Nasdaq's official history for one of its own indexes
    (assetclass=index; COMP is the Nasdaq Composite):
    {iso_date: [iso_date, o, h, l, c, v]}. Raises on failure."""
    url = "https://api.nasdaq.com/api/quote/%s/historical" % symbol
    resp = requests.get(
        url,
        params={"assetclass": "index", "fromdate": first_iso,
                "todate": last_iso, "limit": "9999"},
        headers=NASDAQ_HEADERS, timeout=30)
    resp.raise_for_status()
    data = resp.json()
    rows = (((data or {}).get("data") or {}).get("tradesTable")
            or {}).get("rows") or []
    out = {}
    for row in rows:
        try:
            d = datetime.strptime(row.get("date") or "",
                                  "%m/%d/%Y").date().isoformat()
        except ValueError:
            continue
        close = _nasdaq_num(row.get("close"))
        if close is None or close <= 0:
            continue
        open_ = _nasdaq_num(row.get("open"))
        high = _nasdaq_num(row.get("high"))
        low = _nasdaq_num(row.get("low"))
        vol = _nasdaq_num(row.get("volume"))
        out[d] = [d,
                  round(open_ if open_ is not None else close, 4),
                  round(high if high is not None else close, 4),
                  round(low if low is not None else close, 4),
                  round(close, 4),
                  int(vol) if vol is not None else 0]
    if not out:
        raise ValueError("Nasdaq index history empty for %s"
                         % symbol)
    return out


def _nasdaq_cached(symbol, first_iso, last_iso):
    """fetch_nasdaq_daily with a per-run cache — the return
    cross-checks pull several ETF histories in one run."""
    ck = (symbol, first_iso, last_iso)
    if ck not in _NASDAQ_CACHE:
        _NASDAQ_CACHE[ck] = fetch_nasdaq_daily(symbol, first_iso,
                                               last_iso)
    return _NASDAQ_CACHE[ck]


def _close_agrees(a, b, tol):
    return a > 0 and b > 0 and abs(a / b - 1) <= tol


def _return_check(key, merged, day, fill_close, first_iso, last_iso):
    """Cross-check a candidate fill by returns: the filled
    series' return into `day` (from its own previous bar) must
    track its tracking ETF's same-day return, from Nasdaq
    official history, within 1.5 points — the verify step's
    GOLD-vs-GLD standard. Returns a check label, or None."""
    etf = RETURN_CHECK_ETF.get(key)
    if not etf:
        return None
    prev_days = [d for d in merged if d < day]
    if not prev_days:
        return None
    prev = max(prev_days)
    own_prev = merged[prev][4]
    if not own_prev:
        return None
    try:
        ref = _nasdaq_cached(etf, first_iso, last_iso)
    except Exception:
        return None
    if day not in ref or prev not in ref or not ref[prev][4]:
        return None
    mine_ret = fill_close / own_prev - 1
    ref_ret = ref[day][4] / ref[prev][4] - 1
    if abs(mine_ret - ref_ret) <= 0.015:
        return "Nasdaq %s return agreement (1.5pt)" % etf
    return None


def _yahoo_intraday_last_closes(symbol):
    """{ET date: close of the day's last 15-minute bar} from
    Yahoo's intraday path (15m bars, 1mo range) — a cross-check
    witness for equity fills. The intraday path is served from
    the live quote cache, not the split-restated daily history,
    so it keeps answering for exactly the days the daily path
    nulls (SNDK's split week, 2026-12-01: last-15m closes
    within 0.38% of Nasdaq's official closes on all six days).
    The 5-minute path is NOT used: its final bar for
    2026-11-27 read 86.38 against the official 85.36 close.
    Returns {} when Yahoo does not answer."""
    from datetime import timedelta as _td
    from zoneinfo import ZoneInfo
    et = ZoneInfo("America/New_York")
    for host in HOSTS:
        try:
            resp = requests.get(
                "https://%s/v8/finance/chart/%s" % (host, symbol),
                params={"interval": "15m", "range": "1mo"},
                headers=HEADERS, timeout=30)
            result = resp.json()["chart"]["result"][0]
            stamps = result["timestamp"]
            closes = result["indicators"]["quote"][0]["close"]
            out = {}
            for t, c in zip(stamps, closes):
                if c is None:
                    continue
                # Bucket by TRADE date, not calendar date (23/5,
                # from 2026-12-06): a bar printed at/after 21:00
                # ET belongs to the next day's session, so an
                # overnight print can never pose as that calendar
                # day's "last close" for the witness check.
                dt = datetime.fromtimestamp(t, et)
                d = dt.date()
                if dt.hour >= 21:
                    d = d + _td(days=1)
                out[d.isoformat()] = c
            if out:
                return out
        except Exception:
            continue
    return {}


def _failover_candidate(key, symbol, day, merged, ctx):
    """One date's failover verdict: (bar, source, check) when a
    fill is admitted, (None, reason, None) when it is not. The
    source order is the exchange's own history first, the second
    aggregator second; admission always needs an independent
    agreement, per class:

      BTC        Coinbase (the exchange itself is the source)
      US-listed  Nasdaq official history, admitted when an
                 independent close agrees within 0.5% (verify's
                 ticker tolerance): Yahoo's own short-window
                 answer first (the long-range response is the
                 one that nulls split-restated days), then
                 Yahoo's intraday last close, then Stooq's close,
                 then the instrument's primary source (the
                 issuer's own published history — see the
                 primary-source witness tier below) at the same
                 0.5%. When Nasdaq cannot speak or cannot be
                 admitted, CBOE delayed-quotes history
                 (2026-12-18) is tried as the fill source under
                 the same witnesses at the same 0.5%
      VIX        CBOE's own history, admitted when FRED VIXCLS
                 agrees within 1%
      TNX        FRED DGS10 x10, admitted when Stooq agrees
                 within 1%
      IXIC       Nasdaq's COMP history, admitted when FRED
                 NASDAQCOM agrees within 0.35% or the QQQ return
                 check passes; Stooq has no Composite, so a day
                 COMP lacks stays unfilled
      EURO       Stooq, admitted when FRED DEXUSEU agrees
                 within 0.5%
      the rest   Stooq (futures, SPX, DOW, RUT, DOLLAR),
                 admitted when the tracking-ETF return check
                 passes (verify's GOLD standard, 1.5 points)
    """
    if symbol == "BTC-USD":
        src = ctx.get("coin") or {}
        if day in src:
            return src[day], "Coinbase exchange history", \
                "the exchange itself"
        return None, "no source has the day", None
    if _is_us_listed(symbol):
        nas = ctx.get("nas") or {}
        prim = ctx.get("prim") or {}
        yahoo = ctx.get("yahoo") or {}
        iwit = ctx.get("iwit") or {}
        stq = ctx.get("stq")
        cboe = ctx.get("cboe")

        def _witness_bits():
            return ["Yahoo %s" % ("close %.4f" % yahoo[day][4]
                                  if day in yahoo else "no bar"),
                    "Yahoo intraday %s" % (
                        "close %.4f" % iwit[day] if day in iwit
                        else "no bar"),
                    "Stooq %s" % ("close %.4f" % stq[day][4]
                                  if stq is not None and day in stq
                                  else "unreachable" if stq is None
                                  else "no bar"),
                    "primary source %s" % (
                        "close %.4f" % prim[day] if day in prim
                        else "browser-only (not polled)"
                        if ctx.get("prim_entry") else "no bar")]

        def _admit(bar, source):
            close = bar[4]
            if day in yahoo and _close_agrees(close, yahoo[day][4],
                                              0.005):
                return bar, source, "Yahoo close agreement (0.5%)"
            if day in iwit and _close_agrees(close, iwit[day],
                                             0.005):
                return bar, source, \
                    "Yahoo intraday close agreement (0.5%)"
            if stq is not None and day in stq and \
                    _close_agrees(close, stq[day][4], 0.005):
                return bar, source, "Stooq close agreement (0.5%)"
            if day in prim and _close_agrees(close, prim[day],
                                             0.005):
                return bar, source, \
                    "%s close agreement (0.5%%)" \
                    % (ctx.get("prim_label") or "primary source")
            return None

        nas_refusal = None
        if day in nas:
            admitted = _admit(nas[day], "Nasdaq official history")
            if admitted is not None:
                return admitted
            nas_refusal = "cross-check failed for Nasdaq close " \
                "%.4f: %s" % (nas[day][4], "; ".join(_witness_bits()))
        if cboe is not None and day in cboe:
            admitted = _admit(cboe[day],
                              "CBOE delayed-quotes history")
            if admitted is not None:
                return admitted
            refusal = "cross-check failed for CBOE close " \
                "%.4f: %s" % (cboe[day][4],
                              "; ".join(_witness_bits()))
            if nas_refusal is not None:
                refusal = refusal + "; " + nas_refusal
            return None, refusal, None
        if nas_refusal is not None:
            return None, nas_refusal, None
        if day in prim:
            return None, "no exchange bar for the day; " \
                "the primary source (%s) has it (close " \
                "%.4f) but a lone source cannot admit" \
                % (ctx.get("prim_label") or "issuer", prim[day]), \
                None
        return None, "no source has the day", None
    if key == "VIX":
        try:
            cboe = fetch_cboe_vix_daily()
        except Exception:
            cboe = {}
        if day not in cboe:
            return None, "no source has the day", None
        try:
            fred = fetch_fred_daily("VIXCLS")
        except Exception:
            fred = {}
        if day in fred and _close_agrees(cboe[day][4],
                                         fred[day], 0.01):
            return cboe[day], "CBOE published VIX history", \
                "FRED VIXCLS agreement (1%)"
        return None, "cross-check unavailable or disagrees " \
            "(FRED VIXCLS)", None
    if key == "TNX":
        try:
            fred = fetch_fred_daily("DGS10")
        except Exception:
            fred = {}
        if day not in fred:
            return None, "no source has the day", None
        level = round(10 * fred[day], 4)
        bar = [day, level, level, level, level, 0]
        stq = ctx.get("stq")
        if stq is not None and day in stq and \
                _close_agrees(level, stq[day][4], 0.01):
            return bar, "FRED DGS10 (x10)", \
                "Stooq close agreement (1%)"
        return None, "cross-check unavailable or disagrees " \
            "(Stooq)", None
    if key == "IXIC":
        comp = ctx.get("comp") or {}
        if day not in comp:
            return None, "no source has the day", None
        try:
            fred = fetch_fred_daily("NASDAQCOM")
        except Exception:
            fred = {}
        if day in fred and _close_agrees(comp[day][4],
                                         fred[day], 0.0035):
            return comp[day], \
                "Nasdaq official index history (COMP)", \
                "FRED NASDAQCOM agreement (0.35%)"
        chk = _return_check(key, merged, day, comp[day][4],
                            ctx["first"], ctx["last"])
        if chk:
            return comp[day], \
                "Nasdaq official index history (COMP)", chk
        return None, "cross-check unavailable or disagrees " \
            "(FRED NASDAQCOM / QQQ return)", None
    stq = ctx.get("stq")
    if stq is None:
        return None, "Stooq unreachable", None
    if day not in stq:
        return None, "no source has the day", None
    bar = stq[day]
    if key == "EURO":
        try:
            fred = fetch_fred_daily("DEXUSEU")
        except Exception:
            fred = {}
        if day in fred and _close_agrees(bar[4], fred[day],
                                         0.005):
            return bar, "Stooq daily history", \
                "FRED DEXUSEU agreement (0.5%)"
        return None, "cross-check unavailable or disagrees " \
            "(FRED DEXUSEU)", None
    chk = _return_check(key, merged, day, bar[4],
                        ctx["first"], ctx["last"])
    if chk:
        return bar, "Stooq daily history", chk
    return None, "cross-check unavailable or disagrees " \
        "(tracking-ETF return)", None


# --- Primary-source witness tier (2026-12-01) -------------------
# Johnny's ruling (2026-12-01 17:52-17:53): for any stock, fund,
# or anything, when the aggregator/exchange feeds fail or
# disagree, the issuer's own published source is consulted
# immediately — the company's investor-relations quote/history
# page, the fund sponsor's official page, the exchange — so no
# instrument can sit stuck for days again. He pointed at
# SanDisk's IR page himself after a week of SNDK failures.
#
# The registry (primary_sources.json, beside this script) maps
# an instrument to its issuer's source: URL(s), source type,
# what it can witness (daily / weekly / quote), and whether a
# script can poll it. The tier adds WITNESSES, never loosens
# admission: a primary-source close admits a Nasdaq bar only by
# agreeing with it within the same 0.5% every other equity
# witness must meet, and a primary-source weekly bar ships
# only when an independent aggregation of Nasdaq's daily bars
# agrees with its close at the same 0.5%. A source a script
# cannot poll (browser-only) is never silently skipped: the
# run log escalates it by name the same day, so the gap
# surfaces instead of sitting stuck.
PRIMARY_REGISTRY_FILE = "primary_sources.json"
_PRIMARY_REGISTRY = None  # None = not loaded yet; tests may set

# Every weekly bar this tier filled, with provenance, in the
# FILLS shape. (The weekly file carries no "filled" map today;
# these live in the run log the watchdog reads, exactly like
# the daily fills' log lines.)
WEEKLY_FILLS = []


def load_primary_sources():
    """The primary-source registry: {key: entry}. Loaded once
    per run from primary_sources.json beside this script (the
    repo root in production), falling back to the working
    directory. A missing or unreadable registry leaves the
    tier inert — and says so in the log, never silently."""
    global _PRIMARY_REGISTRY
    if _PRIMARY_REGISTRY is not None:
        return _PRIMARY_REGISTRY
    reg = {}
    for path in (
            os.path.join(os.path.dirname(os.path.abspath(
                __file__)), PRIMARY_REGISTRY_FILE),
            os.path.join(os.getcwd(), PRIMARY_REGISTRY_FILE)):
        try:
            with open(path) as fh:
                reg = (json.load(fh) or {}).get(
                    "instruments") or {}
            break
        except Exception:
            continue
    if not reg:
        log("  PRIMARY-SOURCE registry: no entries loaded "
            "(%s not found beside the script or in the working "
            "directory) — witness tier inert this run"
            % PRIMARY_REGISTRY_FILE)
    _PRIMARY_REGISTRY = reg
    return reg


def primary_entry(key, symbol):
    """The registry entry for an instrument, or None. The
    registry grows one entry per instrument as gaps appear."""
    reg = load_primary_sources()
    return reg.get(key) or reg.get(symbol)


def _primary_browser_only(entry):
    """True when the entry has source(s) but none a script can
    poll — the escalation case."""
    srcs = (entry or {}).get("sources") or []
    return bool(srcs) and not any(
        (s.get("access") or {}).get("mode") == "script-pollable"
        for s in srcs)


def _primary_first_url(entry):
    srcs = (entry or {}).get("sources") or []
    return srcs[0].get("url") if srcs else None


def _primary_csv_history(url):
    """{iso_date: [iso_date, o, h, l, c, v]} from a CSV history
    in the Date,Open,High,Low,Close,Volume shape (the shape
    sponsor/IR history downloads publish). Raises on any bad
    answer — treated as unreachable, never as empty history.
    Same parsing conventions as the Stooq reader."""
    resp = requests.get(url, headers=HEADERS, timeout=30)
    resp.raise_for_status()
    text = resp.text or ""
    head = text.split("\n", 1)[0]
    if "Date" not in head or "Close" not in head:
        raise ValueError("primary source answered a non-CSV "
                         "body")
    out = {}
    for row in csv.DictReader(io.StringIO(text)):
        try:
            d = (row.get("Date") or "").strip()
            close = float(row.get("Close") or "")
            if not d or close <= 0:
                continue

            def _f(name):
                v = row.get(name)
                return float(v) if v not in (None, "", "null") \
                    else close

            vol = row.get("Volume")
            out[d] = [d, round(_f("Open"), 4),
                      round(_f("High"), 4), round(_f("Low"), 4),
                      round(close, 4),
                      int(float(vol)) if vol not in (None, "",
                                                    "null") else 0]
        except (ValueError, TypeError):
            continue
    if not out:
        raise ValueError("primary source returned no bars")
    return out


def fetch_primary_bars(key, symbol, entry):
    """{iso_date: bar} from the instrument's script-pollable
    primary source, or None when no source can be polled from
    here: browser-only entries, an adapter this build does not
    carry, or a fetch that failed (unreachable — never an
    empty history). Adapters are keyed by the registry entry's
    access.adapter; an entry whose endpoint the browser
    investigation has not yet identified stays browser-only
    and escalates instead (see failover_fill /
    primary_weekly_fill)."""
    for src in (entry or {}).get("sources") or []:
        acc = src.get("access") or {}
        if acc.get("mode") != "script-pollable":
            continue
        url = (acc.get("endpoint") or src.get("url") or "")
        url = url.replace("{symbol}", symbol)
        try:
            if acc.get("adapter") == "csv-history":
                return _primary_csv_history(url)
        except Exception:
            continue
    return None


def _aggregate_week(bars_by_date, friday_iso):
    """One weekly bar [friday, o, h, l, c, v] aggregated from
    daily-shaped bars whose week (by week_friday) is the given
    Friday, or None when the week has no bars. A source that
    serves weekly bars directly contributes its single bar for
    the week unchanged in shape: open of the first day, max
    high, min low, close of the last day, summed volume — the
    construction Yahoo's own weekly bars carry."""
    days = sorted(d for d in bars_by_date
                  if week_friday(date.fromisoformat(d))
                  .isoformat() == friday_iso)
    if not days:
        return None
    rows = [bars_by_date[d] for d in days]
    return [friday_iso, rows[0][1],
            max(r[2] for r in rows), min(r[3] for r in rows),
            rows[-1][4], int(sum(r[5] for r in rows))]


def primary_weekly_fill(key, symbol, bars, through_iso):
    """Primary-source tier for a truncated weekly series.

    A weekly series Yahoo truncates (SNDK's post-split weeks)
    skips no week internally, so the date guard cannot see it:
    the series simply stops early and the file publishes
    around it. For every completed Friday the series is
    missing, the tier consults the issuer's own source before
    the series may be declared stuck: a pollable source's week
    is admitted only when an independent aggregation of
    Nasdaq's daily bars for the same week agrees with its
    close within 0.5% — the equity admission tolerance,
    unchanged. A browser-only source, an unanswering source,
    or no registered source at all is logged by name with the
    missing weeks, the same day. Returns (bars, filled)."""
    if not bars or bars[-1][0] >= through_iso:
        return bars, []
    have = {b[0] for b in bars}
    missing = []
    fri = week_friday(date.fromisoformat(bars[-1][0])) \
        + timedelta(days=7)
    while fri.isoformat() <= through_iso:
        if fri.isoformat() not in have:
            missing.append(fri.isoformat())
        fri += timedelta(days=7)
    if not missing:
        return bars, []
    entry = primary_entry(key, symbol)
    label = (entry or {}).get("label") \
        or (entry or {}).get("issuer") or key
    if entry is None:
        log("  PRIMARY %s weekly: series ends %s — missing "
            "completed week(s) %s and no primary source is "
            "registered for it; the gap stands until one is "
            "(registry: %s)"
            % (key, bars[-1][0], ", ".join(missing),
               PRIMARY_REGISTRY_FILE))
        return bars, []
    pbars = fetch_primary_bars(key, symbol, entry)
    if not pbars:
        if _primary_browser_only(entry):
            log("  PRIMARY-SOURCE ESCALATION %s weekly: "
                "primary source browser-only — needs a live "
                "read (%s; %s; missing week(s): %s)"
                % (key, label, _primary_first_url(entry),
                   ", ".join(missing)))
        else:
            log("  PRIMARY %s weekly: primary source (%s) did "
                "not answer — missing week(s) %s stand for "
                "the guard to judge"
                % (key, label, ", ".join(missing)))
        return bars, []
    log("  PRIMARY %s weekly: %s polled — %d bars on hand "
        "for missing week(s) %s"
        % (key, label, len(pbars), ", ".join(missing)))
    merged = {b[0]: b for b in bars}
    filled = []
    for friday in missing:
        cand = _aggregate_week(pbars, friday)
        if cand is None:
            log("  PRIMARY %s weekly %s: the primary source "
                "has no bar for the week — unfilled"
                % (key, friday))
            continue
        try:
            ref = _nasdaq_cached(
                symbol,
                (date.fromisoformat(friday)
                 - timedelta(days=7)).isoformat(), friday)
        except Exception:
            ref = {}
        wit = _aggregate_week(ref, friday)
        if wit and _close_agrees(cand[4], wit[4], 0.005):
            merged[friday] = cand
            filled.append(friday)
            WEEKLY_FILLS.append({
                "key": key, "date": friday, "cadence": "weekly",
                "source": "%s (issuer primary source)" % label,
                "check": "Nasdaq daily aggregation close "
                         "agreement (0.5%)",
                "close": cand[4]})
            log("  FILL %s weekly %s: close %.4f from %s "
                "(cross-check: Nasdaq daily aggregation close "
                "agreement (0.5%%))"
                % (key, friday, cand[4], label))
        else:
            log("  PRIMARY %s weekly %s: primary close %.4f "
                "not admitted — %s"
                % (key, friday, cand[4],
                   "Nasdaq aggregation close %.4f disagrees"
                   % wit[4] if wit else
                   "no Nasdaq witness for the week"))
    return [merged[k] for k in sorted(merged)], filled


def failover_fill(key, symbol, bars, want_dates, first_iso,
                  last_iso, replace=False):
    """Fill missing daily bars from the failover sources.

    want_dates are clipped to [first_iso, last_iso]; with
    replace=False only dates the series lacks are attempted,
    with replace=True a cross-checked fill also replaces a bar
    already present (the feed's self-contradicted stub days).
    Returns (bars, filled_dates, unfilled_dates) with the merged
    series re-sorted. Every admitted fill is logged with its
    source and cross-check and recorded in FILLS; every refusal
    is logged with its reason — a day no source can fill, or no
    cross-check can admit, stays missing for the date guard to
    judge, loudly, exactly as before."""
    wanted = sorted({d for d in want_dates
                     if first_iso <= d <= last_iso})
    have = {b[0] for b in bars}
    if not replace:
        wanted = [d for d in wanted if d not in have]
    if not _is_us_listed(symbol) and symbol != "BTC-USD":
        # Futures/index/FX legacy archive gaps (deep holes the
        # file has always carried) are not fill targets — the
        # guard only demands the recent window, and restating
        # decades-old futures bars from a second aggregator is
        # not this layer's business. Equities keep the standing
        # behaviour: any hole the exchange can fill, it fills.
        _clip = (date.fromisoformat(last_iso)
                 - timedelta(days=DATE_GUARD_WINDOW_DAYS)
                 ).isoformat()
        wanted = [d for d in wanted if d >= _clip]
    if not wanted:
        return bars, [], []
    ctx = {"first": (date.fromisoformat(wanted[0])
                     - timedelta(days=14)).isoformat(),
           "last": wanted[-1]}
    try:
        if symbol == "BTC-USD":
            ctx["coin"] = fetch_coinbase_btc_daily(wanted[0],
                                                   wanted[-1])
        elif _is_us_listed(symbol):
            try:
                ctx["nas"] = _nasdaq_cached(symbol, wanted[0],
                                            wanted[-1])
            except Exception:
                ctx["nas"] = {}
            try:
                ctx["stq"] = fetch_stooq_daily(symbol)
            except Exception:
                ctx["stq"] = None
            try:
                ctx["cboe"] = fetch_cboe_daily(symbol)
            except Exception:
                ctx["cboe"] = None
            # The cross-check's first witness is Yahoo itself,
            # asked again over a short window: the long-range
            # response is the one that nulls split-restated
            # days (SNDK, 2026-12-01: the short window served
            # every day the long one dropped, identical to
            # Nasdaq to the share). Two independent sources
            # agreeing is the admission rule; which of them
            # failed to deliver the primary bar is immaterial.
            try:
                _p1 = int(datetime.combine(
                    date.fromisoformat(wanted[0])
                    - timedelta(days=20),
                    datetime.min.time(),
                    tzinfo=timezone.utc).timestamp())
                _p2 = int(datetime.combine(
                    date.fromisoformat(wanted[-1])
                    + timedelta(days=2),
                    datetime.min.time(),
                    tzinfo=timezone.utc).timestamp())
                _yb, _yh = fetch_yahoo_daily_holed(symbol,
                                                   _p1, _p2)
                ctx["yahoo"] = {b[0]: b for b in _yb}
            except Exception:
                ctx["yahoo"] = {}
            try:
                ctx["iwit"] = _yahoo_intraday_last_closes(
                    symbol)
            except Exception:
                ctx["iwit"] = {}
            # Primary-source witness tier (2026-12-01): the
            # issuer's own published source, consulted before
            # the series can be declared stuck. A pollable
            # source joins the witness set; a browser-only
            # source is remembered so an unfilled day escalates
            # by name below instead of sitting silent.
            _pentry = primary_entry(key, symbol)
            if _pentry:
                _pbars = fetch_primary_bars(key, symbol,
                                             _pentry)
                if _pbars:
                    ctx["prim"] = {d: b[4] for d, b in
                                   _pbars.items()}
                    ctx["prim_label"] = _pentry.get("label") \
                        or _pentry.get("issuer") \
                        or "primary source"
                    log("  PRIMARY %s: %s polled — %d bars "
                        "on hand as witness"
                        % (key, ctx["prim_label"],
                           len(_pbars)))
                elif _primary_browser_only(_pentry):
                    ctx["prim_entry"] = _pentry
        else:
            if key == "IXIC":
                try:
                    ctx["comp"] = fetch_nasdaq_index_daily(
                        "COMP", wanted[0], wanted[-1])
                except Exception:
                    ctx["comp"] = {}
            try:
                ctx["stq"] = fetch_stooq_daily(symbol)
            except Exception:
                ctx["stq"] = None
    except Exception as exc:
        log("  FILL FAILED for %s (%s): %s — holes stand for "
            "the date guard to judge" % (key, symbol, exc))
        return bars, [], wanted
    merged = {b[0]: b for b in bars}
    filled, unfilled = [], []
    for day in wanted:
        bar, source, check = _failover_candidate(
            key, symbol, day, merged, ctx)
        if bar is not None:
            merged[day] = bar
            filled.append(day)
            # The same hole can be filled twice in one run
            # (the in-loop fill and the post-loop pass walk
            # overlapping series states); the provenance map
            # names each filled bar once.
            if not any(f["key"] == key and f["date"] == day
                       for f in FILLS):
                FILLS.append({"key": key, "date": day,
                              "source": source, "check": check,
                              "close": bar[4]})
            log("  FILL %s %s: close %.4f from %s "
                "(cross-check: %s)"
                % (key, day, bar[4], source, check))
        else:
            unfilled.append((day, source))
    if unfilled:
        shown = "; ".join("%s (%s)" % (d, r)
                          for d, r in unfilled[:4])
        log("  UNFILLED %s: %d day(s): %s%s"
            % (key, len(unfilled), shown,
               " …" if len(unfilled) > 4 else ""))
    if unfilled and ctx.get("prim_entry"):
        _pe = ctx["prim_entry"]
        log("  PRIMARY-SOURCE ESCALATION %s: primary source "
            "browser-only — needs a live read (%s; %s; "
            "unfilled: %s)"
            % (key, _pe.get("label") or _pe.get("issuer")
               or key, _primary_first_url(_pe),
               ", ".join(d for d, _r in unfilled[:4])))
    return [merged[k] for k in sorted(merged)], filled, \
        [d for d, _r in unfilled]


def fill_daily_holes(key, symbol, bars, hole_dates, first_iso,
                     last_iso):
    """Fill feed-nulled daily bars from the failover sources.

    hole_dates are the days the feed timestamped but returned no
    bar for, already clipped by the caller to the completed-day
    window. Returns (bars, filled_dates, unfilled_dates) with
    the merged series re-sorted. (2026-12-01: this is the
    failover fill — see failover_fill; before it, indexes,
    futures and FX holes had no source at all and an equity fill
    shipped on the exchange's word alone.)"""
    return failover_fill(key, symbol, bars, hole_dates,
                         first_iso, last_iso)


def fetch_yahoo_adjclose(symbol, period1, period2):
    """Daily ADJUSTED closes: (dates, values), oldest first.

    The rotation veto's one input the plain daily fetch does
    not carry: sell study #2 built its sector RS lines from
    Yahoo's dividend/split-adjusted closes, so the production
    regime reads the same series (indicators.adjclose), never
    the raw close. Bars with no adjusted close are skipped —
    the study's own construction. A response with no adjclose
    block at all is a failure, not an empty series."""
    last_exc = None
    for host in HOSTS:
        url = "https://%s/v8/finance/chart/%s" % (host, symbol)
        try:
            resp = requests.get(
                url,
                params={"period1": period1, "period2": period2,
                        "interval": "1d", "events": "div,split"},
                headers=HEADERS,
                timeout=30,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:  # try the mirror host before giving up
            last_exc = exc
            continue
        result = (data.get("chart") or {}).get("result") or []
        if not result:
            err = (data.get("chart") or {}).get("error") or {}
            raise ValueError("no chart result: %s" % err)
        adj = (result[0].get("indicators", {}).get("adjclose")
               or [{}])[0].get("adjclose")
        if adj is None:
            raise ValueError("no adjclose block for %s" % symbol)
        stamps = result[0].get("timestamp") or []
        by_date = {}
        for i, ts in enumerate(stamps):
            v = adj[i] if i < len(adj) else None
            if v is None or float(v) <= 0:
                continue  # no adjusted close, no bar
            d = datetime.fromtimestamp(ts, tz=timezone.utc).date().isoformat()
            by_date[d] = float(v)
        dates = sorted(by_date)
        return dates, [by_date[d] for d in dates]
    raise last_exc if last_exc else ValueError("no host answered")


# --- Sector Rotation block data (2026-12-02) ---------------------------
# The Finance page's Sector Rotation block (inside Stock Review)
# reads its data from the daily file's "sectors" key: for each of
# the eleven Select Sector SPDR funds, the full daily history as
# compact points [yyyymmdd, adjClose, close, volumeShares] — the
# adjusted close drives the block's Performance, Momentum and RSI
# lines, the raw close times share volume is its dollar volume —
# plus one trailing P/E per fund from the issuer's own published
# figures (see fetch_sector_pe), fetched in this same run.
# Market context only: these funds never join
# the chart's own series, the scoreboard, the alert watch list or
# the stock picker groups.
#
# Failure discipline matches the rest of this file. A fund whose
# history cannot be fetched publishes its previous points (the
# payload's own as-of date and the points' own last day keep that
# honest on the page). A P/E the quote call does not return is
# simply absent — never estimated, never carried from a previous
# run.
SECTOR_ROTATION_FUNDS = ["XLK", "XLF", "XLV", "XLE", "XLY", "XLP",
                         "XLI", "XLB", "XLU", "XLRE", "XLC"]


def fetch_sector_points(symbol, through_iso):
    """One fund's full daily history as compact points.

    [yyyymmdd, adjClose, close, volumeShares], oldest first, from
    the same v8 chart response the rest of this builder reads:
    indicators.quote for the raw close and volume,
    indicators.adjclose for the dividend- and split-adjusted
    close (a bar with no adjusted close falls back to its raw
    close, the mock's convention). Bars with no close are
    skipped; nothing past through_iso (the last completed day)
    ships, so a still-forming bar never reaches the page.
    """
    last_exc = None
    for host in HOSTS:
        url = "https://%s/v8/finance/chart/%s" % (host, symbol)
        try:
            resp = requests.get(
                url,
                params={"period1": 0, "period2": int(time.time()),
                        "interval": "1d", "events": "div,split"},
                headers=HEADERS,
                timeout=60,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:  # try the mirror host before giving up
            last_exc = exc
            continue
        result = (data.get("chart") or {}).get("result") or []
        if not result:
            err = (data.get("chart") or {}).get("error") or {}
            raise ValueError("no chart result: %s" % err)
        indicators = result[0].get("indicators", {})
        quote = (indicators.get("quote") or [{}])[0]
        closes = quote.get("close") or []
        vols = quote.get("volume") or []
        adj = (indicators.get("adjclose")
               or [{}])[0].get("adjclose") or []
        stamps = result[0].get("timestamp") or []
        by_date = {}
        for i, ts in enumerate(stamps):
            close = closes[i] if i < len(closes) else None
            if close is None or float(close) <= 0:
                continue
            d = datetime.fromtimestamp(ts, tz=timezone.utc).date()
            iso = d.isoformat()
            if iso > through_iso:
                continue  # a still-forming day never ships
            a = adj[i] if i < len(adj) else None
            if a is None or float(a) <= 0:
                a = close
            vol = vols[i] if i < len(vols) and vols[i] is not None else 0
            by_date[iso] = [int(d.strftime("%Y%m%d")), round(float(a), 2),
                            round(float(close), 2), int(vol)]
        points = [by_date[k] for k in sorted(by_date)]
        if not points:
            raise ValueError("no usable bars for %s" % symbol)
        return points
    raise last_exc if last_exc else ValueError("no host answered")


# The funds' page slugs on ssga.com, State Street's SPDR site.
SECTOR_PE_SLUGS = {
    "XLK": "the-technology-select-sector-spdr-fund-xlk",
    "XLF": "the-financial-select-sector-spdr-fund-xlf",
    "XLV": "the-health-care-select-sector-spdr-fund-xlv",
    "XLE": "the-energy-select-sector-spdr-fund-xle",
    "XLY": "the-consumer-discretionary-select-sector-spdr-fund-xly",
    "XLP": "the-consumer-staples-select-sector-spdr-fund-xlp",
    "XLI": "the-industrial-select-sector-spdr-fund-xli",
    "XLB": "the-materials-select-sector-spdr-fund-xlb",
    "XLU": "the-utilities-select-sector-spdr-fund-xlu",
    "XLRE": "the-real-estate-select-sector-spdr-fund-xlre",
    "XLC": "the-communication-services-select-sector-spdr-fund-xlc",
}


def _cell_after(html, pos):
    """Text of the first <td> cell at or after pos, or None."""
    td = html.find("<td", pos)
    if td < 0:
        return None
    gt = html.find(">", td)
    lt = html.find("<", gt)
    if gt < 0 or lt < 0:
        return None
    return html[gt + 1:lt].strip()


def _ssga_page_pe(html):
    """(trailing P/E, as-of ISO date) from one SSGA fund page.

    State Street publishes no fund-level trailing P/E — the Fund
    Characteristics table carries only the forward FY1 ratio. The
    trailing figure on the page is the "Price/Earnings" row of the
    Index Characteristics table: the tracked Select Sector index's
    P/E, the issuer's published figure for the portfolio the fund
    holds holding-for-holding. (None, None) when the page does not
    carry it in the expected shape.
    """
    idx = html.find("Index Characteristics")
    if idx < 0:
        return None, None
    seg = html[idx:idx + 12000]
    pe = None
    pos = 0
    while pe is None:
        p = seg.find("Price/Earnings", pos)
        if p < 0:
            break
        tail = seg[p + len("Price/Earnings"):
                   p + len("Price/Earnings") + 40]
        if tail.lstrip().startswith("</th>"):
            raw = _cell_after(seg, p)
            try:
                value = float(raw)
            except (TypeError, ValueError):
                value = None
            if value and value > 0:
                pe = round(value, 2)
            break  # the plain row exists but is unusable — stop
        pos = p + 1  # a "Price/Earnings Ratio FY1" row — keep going
    asof = None
    a = seg.find("as of ")
    if 0 <= a <= 4000:
        tokens = seg[a + 6:a + 46].split("<")[0].split()
        if len(tokens) >= 3:
            text = " ".join(tokens[:3]).strip('",.')
            for fmt in ("%b %d %Y", "%B %d %Y"):
                try:
                    asof = datetime.strptime(
                        text, fmt).date().isoformat()
                    break
                except ValueError:
                    continue
    return pe, asof


def _fetch_sector_pe_ssga(symbols):
    """{symbol: (pe, asof_iso)} from State Street's fund pages."""
    out = {}
    for sym in symbols:
        slug = SECTOR_PE_SLUGS.get(sym)
        if not slug:
            continue
        try:
            resp = requests.get(
                "https://www.ssga.com/us/en/intermediary/etfs/"
                "funds/" + slug,
                headers=NASDAQ_HEADERS, timeout=60)
            resp.raise_for_status()
            pe, asof = _ssga_page_pe(resp.text)
        except Exception as exc:
            log("  sectors: P/E %s — State Street fetch failed "
                "(%s)" % (sym, exc))
            continue
        if pe is not None:
            out[sym] = (pe, asof)
        else:
            log("  sectors: P/E %s — no trailing P/E parsed from "
                "the State Street page" % sym)
        time.sleep(0.4)  # be polite to the endpoint
    return out


def _fetch_sector_pe_stockanalysis(symbols):
    """{symbol: pe} from stockanalysis.com's ETF pages — the
    fallback for a run where State Street's pages cannot be read
    at all."""
    out = {}
    for sym in symbols:
        try:
            resp = requests.get(
                "https://stockanalysis.com/etf/%s/" % sym.lower(),
                headers=NASDAQ_HEADERS, timeout=60)
            resp.raise_for_status()
            p = resp.text.find("PE Ratio</td>")
            raw = _cell_after(resp.text, p) if p >= 0 else None
            value = float(raw) if raw else None
        except Exception as exc:
            log("  sectors: P/E %s — stockanalysis fetch failed "
                "(%s)" % (sym, exc))
            continue
        if value and value > 0:
            out[sym] = round(value, 2)
        time.sleep(0.4)  # be polite to the endpoint
    return out


def fetch_sector_pe(symbols):
    """Trailing P/E per symbol: (pe, pe_asof, source).

    This was Yahoo's v7 quote API behind the cookie + crumb
    handshake. The handshake works from a residential IP, but
    Yahoo answers 429 (Too Many Requests) to the automation
    environment's egress on the whole quote family — proven
    2026-12-02 by two probe runs inside GitHub Actions itself:
    ten handshake variants (fc.yahoo.com and finance.yahoo.com
    priming, query1 and query2, consent priming, crumb-less) and
    six patient retries over ~100 seconds all drew 429, and the
    v8 chart control call was throttled in the same run. A route
    that only works outside the environment it must run in is no
    route, so the figures now come from the issuer: State Street
    Global Advisors' own fund pages (see _ssga_page_pe for the
    one definitional note — the published trailing figure is the
    tracked index's, the fund holding the index
    holding-for-holding). stockanalysis.com's ETF pages are the
    fallback when State Street cannot be read at all; the two
    agreed within ~1 on every fund the day this was wired. A fund
    no source prices is simply absent from the result — never
    estimated, never carried from a previous run.
    """
    found = _fetch_sector_pe_ssga(symbols)
    if found:
        pe = {sym: v[0] for sym, v in found.items()}
        asofs = [v[1] for v in found.values() if v[1]]
        pe_asof = (max(set(asofs), key=asofs.count)
                   if asofs else None)
        return pe, pe_asof, "ssga"
    log("  sectors: P/E — State Street pages yielded nothing; "
        "falling back to stockanalysis.com")
    return _fetch_sector_pe_stockanalysis(symbols), None, \
        "stockanalysis"


def build_sector_rotation(today, through_day, prev):
    """The daily file's "sectors" payload (see the section note).

    Per fund: fresh points, or the previous run's points when the
    fetch fails. The payload's as-of date is the run date when at
    least one fund refreshed; when nothing refreshed, the previous
    payload's points stand under their original as-of date. P/E
    figures are this run's or absent — "pe_asof" dates them.
    """
    prev = prev or {}
    prev_funds = prev.get("funds") or {}
    through_iso = through_day.isoformat()
    funds = {}
    fresh = 0
    for sym in SECTOR_ROTATION_FUNDS:
        try:
            points = fetch_sector_points(sym, through_iso)
            if len(points) < 250:
                raise ValueError("only %d points" % len(points))
            funds[sym] = points
            fresh += 1
            log("  sectors: %s — %d daily points through %d"
                % (sym, len(points), points[-1][0]))
        except Exception as exc:
            if prev_funds.get(sym):
                funds[sym] = prev_funds[sym]
                log("  sectors: %s FAILED (%s) — its previous %d "
                    "points stand" % (sym, exc, len(prev_funds[sym])))
            else:
                log("  sectors: %s FAILED (%s) — no previous points; "
                    "the fund is absent this run" % (sym, exc))
        time.sleep(0.4)  # be polite to the endpoint
    if not funds:
        return None
    try:
        pe, pe_asof, pe_source = fetch_sector_pe(
            SECTOR_ROTATION_FUNDS)
        log("  sectors: trailing P/E for %d of %d funds "
            "(source: %s, as of %s)"
            % (len(pe), len(SECTOR_ROTATION_FUNDS), pe_source,
               pe_asof or today.isoformat()))
    except Exception as exc:
        pe, pe_asof, pe_source = {}, None, None
        log("  sectors: P/E fetch failed (%s) — no P/E figures "
            "this run" % exc)
    source = ("Yahoo Finance — v8 chart API daily history "
              "(dividend- and split-adjusted closes), fetched "
              "by this run")
    if pe_source == "ssga":
        source += ("; trailing P/E as published by State Street "
                   "Global Advisors on each fund's page (the "
                   "tracked index's Price/Earnings, Index "
                   "Characteristics), fetched by this run")
    elif pe_source == "stockanalysis":
        source += ("; trailing P/E from stockanalysis.com's ETF "
                   "pages, fetched by this run")
    payload = {
        "asof": today.isoformat() if fresh else prev.get("asof"),
        "source": source,
        "pe": pe,
        "funds": funds,
    }
    if pe:
        payload["pe_asof"] = pe_asof or today.isoformat()
        payload["pe_source"] = pe_source
    return payload



def fetch_edgar_json(url):
    resp = requests.get(url, headers=EDGAR_HEADERS, timeout=60)
    resp.raise_for_status()
    return resp.json()


def load_cik_map():
    """ticker -> zero-padded CIK, from the SEC's own ticker file."""
    data = fetch_edgar_json(EDGAR_TICKERS_URL)
    out = {}
    for row in data.values():
        out[row["ticker"]] = str(row["cik_str"]).zfill(10)
    return out


def fetch_splits(symbol):
    """Split events for a ticker from Yahoo's v8 chart API:
    [(date_iso, factor)] oldest first, factor = numerator/denominator
    (10 for a 10:1 split). Each event's own `date` is the split day;
    the map key is only the monthly bar's timestamp, so it is used
    only when an event carries no date. Raises on any failure — the
    caller treats that as 'unknown' and ships no fresh P/E rather
    than an unadjusted one."""
    last_exc = None
    for host in HOSTS:
        url = "https://%s/v8/finance/chart/%s" % (host, symbol)
        try:
            resp = requests.get(
                url,
                params={"range": "max", "interval": "1mo",
                        "events": "split"},
                headers=HEADERS,
                timeout=30,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:  # try the mirror host before giving up
            last_exc = exc
            continue
        result = (data.get("chart") or {}).get("result") or []
        if not result:
            err = (data.get("chart") or {}).get("error") or {}
            raise ValueError("no chart result: %s" % err)
        splits_map = (result[0].get("events") or {}).get("splits") or {}
        out = []
        for ts, ev in splits_map.items():
            num = ev.get("numerator")
            den = ev.get("denominator")
            if not num or not den:
                continue
            stamp = ev.get("date") or int(ts)
            day = datetime.fromtimestamp(int(stamp),
                                         tz=timezone.utc).date()
            out.append((day.isoformat(), float(num) / float(den)))
        return sorted(out)
    raise last_exc if last_exc else ValueError("no host answered")


def split_factor_after(day, splits):
    """Cumulative split factor for splits strictly after `day`.
    splits: [(date_iso, factor)] with factor = numerator/denominator.
    (Same helper as update_finance.py's scoreboard block.)"""
    factor = 1.0
    for split_date, split_factor in splits:
        if split_date > day:
            factor *= split_factor
    return factor


def _pick_original(rows_at_end):
    """The figure from the ORIGINAL filing for one period end.

    companyfacts carries several rows per period end: the original
    filing's figure and later filings' restated comparatives. The
    original filing is the earliest `filed` at the end; within it,
    the value repeated most often across all filings at that end
    wins, then the largest magnitude. Returns (val, filed).
    (Mirrors update_finance.py's scoreboard helper.)
    """
    from collections import Counter
    earliest = min(e.get("filed", "") for e in rows_at_end)
    group = [e for e in rows_at_end if e.get("filed", "") == earliest]
    if len({e["val"] for e in group}) == 1:
        return group[0]["val"], earliest
    counts = Counter(e["val"] for e in rows_at_end)
    best = max(group, key=lambda e: (counts[e["val"]], abs(e["val"])))
    return best["val"], earliest


def build_eps_periods(facts, splits):
    """Split EPS facts into standalone quarters and annuals.

    A standalone quarter spans 70-110 days, an annual 330-380; the
    6/9-month year-to-date facts income statements also carry fall
    between those bands and are ignored. Per period end, the value
    is the ORIGINAL filing's figure (see _pick_original), divided by
    the splits that occurred after that filing — Yahoo's closes are
    split-adjusted, so each period's EPS must be brought onto the
    same basis before it can divide into them. `avail` is the
    original filing date (the first day the period was public). Q4
    is then derived for every annual whose three inner quarters are
    known: annual minus their sum (all on the adjusted basis),
    public from the annual's first filing. When `splits` is None
    the caller does not call this at all — unadjusted history is
    never shipped.
    """
    def parse(s):
        return date.fromisoformat(s)

    q_rows, a_rows = {}, {}
    for f in facts:
        if "start" not in f or "end" not in f or "filed" not in f:
            continue
        dur = (parse(f["end"]) - parse(f["start"])).days
        if 70 <= dur <= 110:
            q_rows.setdefault(f["end"], []).append(f)
        elif 330 <= dur <= 380:
            a_rows.setdefault(f["end"], []).append(f)

    def build(rows_by_end):
        out = []
        for end in sorted(rows_by_end):
            rows = rows_by_end[end]
            val, filed = _pick_original(rows)
            val = val / split_factor_after(filed, splits)
            out.append({"end": end,
                        "start": min(r["start"] for r in rows),
                        "val": val, "avail": filed})
        return out

    quarters = build(q_rows)
    annuals = build(a_rows)
    have = {q["end"] for q in quarters}
    for a in annuals:
        if a["end"] in have:
            continue
        inside = [q for q in quarters if a["start"] < q["end"] < a["end"]]
        if len(inside) == 3:
            quarters.append({"end": a["end"], "start": a["start"],
                             "val": round(a["val"] - sum(q["val"] for q in inside), 4),
                             "avail": a["avail"]})
            have.add(a["end"])
    quarters.sort(key=lambda q: q["end"])
    return quarters, annuals


def ttm_eps_at(quarters, annuals, friday):
    """TTM diluted EPS knowable on `friday` (ISO date), or None.

    The last four quarters public by then, required to look like a
    real consecutive year (span <= 380 days, no gap over 200). With
    no usable quarter set at all, an annual-only filer's latest
    public annual stands in.
    """
    avail = [q for q in quarters if q["avail"] <= friday]
    if len(avail) >= 4:
        last4 = avail[-4:]
        ends = [date.fromisoformat(q["end"]) for q in last4]
        if (ends[-1] - ends[0]).days <= 380 and all(
                (ends[i + 1] - ends[i]).days <= 200 for i in range(3)):
            return sum(q["val"] for q in last4)
    if not avail:
        ann = [a for a in annuals if a["avail"] <= friday]
        if ann:
            return ann[-1]["val"]
    return None


def compute_pe(bars, facts, splits):
    """The pe array for one series: close / point-in-time TTM EPS,
    null wherever the TTM is unknown or not positive."""
    quarters, annuals = build_eps_periods(facts, splits)
    if not quarters and not annuals:
        return None
    out = []
    for b in bars:
        ttm = ttm_eps_at(quarters, annuals, b[0])
        out.append(round(b[4] / ttm, 2) if ttm is not None and ttm > 0
                   else None)
    return out


# ------------------------------------------------- earnings events
# Point-in-time quarterly earnings events for Johnny's 19 stocks,
# the data under the adopted B1 door / S4 veto (see the formula
# notes above compute_indicator_signals). The construction is the
# earnings study's, reproduced exactly (study #6, 2026-11-23):
# - every figure AS FIRST REPORTED: per fiscal period the
#   earliest filing wins; restated values in later filings are
#   never used;
# - a quarter is a flow duration of 75-110 days, an annual
#   330-380; periods are keyed by END date (different concepts
#   tag the same quarter with start dates a day apart);
# - Q4 is derived as the fiscal year minus the three quarters
#   inside that year's own window, public at the annual's
#   filing date;
# - gross profit is derived as revenue minus cost where the
#   GrossProfit tag is absent (marked nowhere — the study's
#   events carry it identically);
# - EPS is filled as net income / share count only where the
#   EPS tag itself is absent;
# - an event's public date is the LATEST filed date among its
#   components (the quarter is only fully public when every
#   used figure is public), and it becomes tradable on the
#   first trading day strictly after that date.
# TSM files under ifrs-full (its us-gaap concepts are absent);
# every feature built on its facts is a ratio, so the TWD unit
# washes out — and in practice its facts carry no quarterly
# durations at all, so it builds no events, exactly as the
# study found. NBIS likewise files annual periods only.

EARNINGS_KEYS = ["GOOGL", "ASST", "CIFR", "SPCX", "NBIS", "IREN",
                 "AAOI", "NVDA", "AMD", "PLTR", "MU", "TSLA", "MSTR",
                 "TSM", "LLY", "WM", "COST", "JPM", "WMT",
                 "CNSWF", "CRWV", "BRK.B"]

# Earnings for a member with no EDGAR record, carried in a
# committed companyfacts-shaped file that build_earnings_events
# reads exactly as it reads an EDGAR document. CNSWF
# (Constellation Software) files on SEDAR+ in Canada and has no
# SEC companyfacts document; on Johnny's ruling of 2026-12-02
# ("you just go to their website or find a source or two sources
# for it — don't wait around with broken information or missing
# information") its earnings are sourced from the company's own
# SEDAR+-filed record — its quarterly results releases and the
# Quarterly Results table in its MD&A — corroborated against
# independent coverage, instead of being left missing. Every
# figure in the file is in U.S. dollars, the currency
# Constellation reports in (its statements are "in millions of
# U.S. dollars"); the TSX listing trades in CAD but no figure
# there is a CAD figure. The file itself carries the full
# provenance note.
LOCAL_EARNINGS_FACTS = {"CNSWF": "cnswf_facts.json"}


def _local_earnings_facts(key):
    """The committed companyfacts-shaped document for key, or
    None when it cannot be read (the caller then treats the name
    as having no earnings record — no door, no veto, no error)."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        LOCAL_EARNINGS_FACTS[key])
    try:
        with open(path) as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None
_EARN_REV_CHAIN = ["RevenueFromContractWithCustomerExcludingAssessedTax",
                   "SalesRevenueNet", "Revenues",
                   "RevenuesNetOfInterestExpense"]
_EARN_SHARES_CHAIN = ["WeightedAverageNumberOfDilutedSharesOutstanding",
                      "WeightedAverageNumberOfSharesOutstandingBasic"]
_EARN_COST_CHAIN = ["CostOfRevenue", "CostOfGoodsAndServicesSold",
                    "CostOfGoodsSold"]


def _earn_entries(facts, taxonomy, tag):
    """All flow facts for one concept, flattened across units:
    [{start, end, val, filed, dur}] with dur in days, inclusive."""
    units = (facts.get("facts", {}).get(taxonomy, {}).get(tag, {})
             .get("units", {}))
    out = []
    for entries in units.values():
        for e in entries:
            if "start" not in e or "end" not in e:
                continue
            dur = (date.fromisoformat(e["end"])
                   - date.fromisoformat(e["start"])).days + 1
            out.append({"start": e["start"], "end": e["end"],
                        "val": e["val"], "filed": e["filed"],
                        "dur": dur})
    return out


def _earn_instant(facts, taxonomy, tag):
    """Instant (balance-sheet-date) facts: {end: earliest-filed
    entry}."""
    units = (facts.get("facts", {}).get(taxonomy, {}).get(tag, {})
             .get("units", {}))
    out = {}
    for entries in units.values():
        for e in entries:
            if "end" not in e:
                continue
            k = e["end"]
            if k not in out or e["filed"] < out[k]["filed"]:
                out[k] = {"val": e["val"], "filed": e["filed"]}
    return out


def _earn_first_reported(entries, lo, hi):
    """{(start, end): entry} within a duration band, keeping the
    earliest-filed entry per period."""
    best = {}
    for e in entries:
        if not (lo <= e["dur"] <= hi):
            continue
        k = (e["start"], e["end"])
        if k not in best or e["filed"] < best[k]["filed"]:
            best[k] = e
    return best


def _earn_concept(facts, taxonomy, tags):
    """Merged quarterly/annual first-reported maps for a concept
    given a fallback tag chain: per period, the first tag that
    reports it wins."""
    q, a = {}, {}
    for tag in tags:
        entries = _earn_entries(facts, taxonomy, tag)
        for k, e in _earn_first_reported(entries, 75, 110).items():
            q.setdefault(k, e)
        for k, e in _earn_first_reported(entries, 330, 380).items():
            a.setdefault(k, e)
    return q, a


def build_earnings_events(key, facts):
    """The event list for one of the 19: [{end, filed, eps, ni,
    rev, gp, oi, derived_q4, eps_derived}] sorted by period end.
    `facts` is the company's full EDGAR companyfacts document."""
    if key in ("TSM", "CNSWF"):
        # Foreign issuers: us-gaap concepts are absent; the facts
        # live under ifrs-full. (CNSWF's facts are the committed
        # local record — see LOCAL_EARNINGS_FACTS.)
        tax = "ifrs-full"
        eps_q, eps_a = _earn_concept(facts, tax, [
            "DilutedEarningsLossPerShare", "BasicEarningsLossPerShare"])
        ni_q, ni_a = _earn_concept(facts, tax, [
            "ProfitLoss",
            "ProfitLossAttributableToOwnersOfParent"])
        rev_q, rev_a = _earn_concept(facts, tax, ["Revenue"])
        gp_q, gp_a = _earn_concept(facts, tax, ["GrossProfit"])
        oi_q, oi_a = _earn_concept(facts, tax, [
            "ProfitLossFromOperatingActivities"])
        cost_q, cost_a = {}, {}
        sh_q, sh_inst = {}, {}
    else:
        tax = "us-gaap"
        eps_q, eps_a = _earn_concept(facts, tax, [
            "EarningsPerShareDiluted", "EarningsPerShareBasic"])
        ni_q, ni_a = _earn_concept(facts, tax, ["NetIncomeLoss"])
        rev_q, rev_a = _earn_concept(facts, tax, _EARN_REV_CHAIN)
        gp_q, gp_a = _earn_concept(facts, tax, ["GrossProfit"])
        oi_q, oi_a = _earn_concept(facts, tax, ["OperatingIncomeLoss"])
        cost_q, cost_a = _earn_concept(facts, tax, _EARN_COST_CHAIN)
        sh_q, _sh_a = _earn_concept(facts, tax, _EARN_SHARES_CHAIN)
        sh_inst = _earn_instant(facts, tax,
                                "CommonStockSharesOutstanding")

    # Periods are keyed by END date from here on (see the section
    # notes). Within a concept, duplicate ends keep the earliest
    # filing.
    def by_end(m):
        out = {}
        for (_s, e), ent in m.items():
            if e not in out or ent["filed"] < out[e]["filed"]:
                out[e] = ent
        return out

    eps_q, eps_a = by_end(eps_q), by_end(eps_a)
    ni_q, ni_a = by_end(ni_q), by_end(ni_a)
    rev_q, rev_a = by_end(rev_q), by_end(rev_a)
    gp_q, gp_a = by_end(gp_q), by_end(gp_a)
    oi_q, oi_a = by_end(oi_q), by_end(oi_a)
    cost_q, cost_a = by_end(cost_q), by_end(cost_a)
    sh_q = by_end(sh_q)
    concepts = {"eps": (eps_q, eps_a), "ni": (ni_q, ni_a),
                "rev": (rev_q, rev_a), "gp": (gp_q, gp_a),
                "oi": (oi_q, oi_a)}

    # Gross profit derived as revenue - cost where the GrossProfit
    # tag is absent for a period (GOOGL, LLY, WM, WMT, COST report
    # cost lines instead). Never overrides a reported gross profit.
    for e, cent in cost_q.items():
        if e in rev_q and e not in gp_q:
            gp_q[e] = {"val": rev_q[e]["val"] - cent["val"],
                       "filed": max(rev_q[e]["filed"], cent["filed"])}
    for e, cent in cost_a.items():
        if e in rev_a and e not in gp_a:
            gp_a[e] = {"start": rev_a[e]["start"],
                       "val": rev_a[e]["val"] - cent["val"],
                       "filed": max(rev_a[e]["filed"], cent["filed"])}

    quarters = {}
    for name, (qm, _am) in concepts.items():
        for e, ent in qm.items():
            rec = quarters.setdefault(e, {})
            rec[name] = ent["val"]
            rec.setdefault("_filed", []).append(ent["filed"])

    # Q4 derivation: FY value minus the three quarters of that
    # fiscal year, matched by the annual period's own window
    # (start, end] — NOT by the fy field: a first-reported entry
    # can be a comparative carried in a later filing whose fy
    # label names the later year, which poisons fy matching.
    for name, (qm, am) in concepts.items():
        for e, fy_ent in am.items():
            s_a = fy_ent["start"]
            qs = [ent for qe, ent in qm.items() if s_a < qe < e]
            if len(qs) != 3:
                continue
            if e in quarters and name in quarters[e]:
                continue  # a direct quarter already ends at FY end
            rec = quarters.setdefault(e, {})
            if name not in rec:
                rec[name] = fy_ent["val"] - sum(q["val"] for q in qs)
                rec.setdefault("_filed", []).append(fy_ent["filed"])
                rec["_derived"] = True

    events = []
    for e, rec in quarters.items():
        ev = {"end": e, "filed": max(rec["_filed"]),
              "eps": rec.get("eps"), "ni": rec.get("ni"),
              "rev": rec.get("rev"), "gp": rec.get("gp"),
              "oi": rec.get("oi"),
              "derived_q4": bool(rec.get("_derived")),
              "eps_derived": False}
        # EPS filled definitionally as net income / weighted
        # diluted shares where the EPS tag itself is absent for
        # the period (the tag is thin for TSLA before 2015). Both
        # inputs are as-first-reported; the fill is marked.
        if ev["eps"] is None and ev["ni"] is not None:
            den = sh_q.get(e) or sh_inst.get(e)
            if den and den["val"]:
                ev["eps"] = ev["ni"] / den["val"]
                ev["eps_derived"] = True
                ev["filed"] = max(ev["filed"], den["filed"])
        events.append(ev)
    events.sort(key=lambda x: x["end"])
    return events


def earnings_daily_state(events, bar_dates):
    """The latest-print state on each bar, as the study computed
    it: {age, eps_yoy, rev_yoy, gm_chg_yoy} lists aligned 1:1
    with bar_dates (None on a bar with no live print or no
    computable leg), or None if no event is ever tradable.

    Year-over-year legs are positional (four events back) with
    chain breaks wherever consecutive period ends gap by more
    than 150 days — lags across a break are missing, never
    interpolated. EPS YoY divides by the year-ago EPS only when
    it is positive (the study's rule; a negative base makes the
    ratio meaningless). Age is trading days since the print
    became tradable."""
    n = len(bar_dates)
    ords = [date.fromisoformat(d).toordinal() for d in bar_dates]
    ends = [date.fromisoformat(e["end"]).toordinal() for e in events]

    def lag(i, k, field):
        if i - k < 0:
            return None
        for m in range(i - k + 1, i + 1):
            if ends[m] - ends[m - 1] > 150:
                return None
        return events[i - k][field]

    live = []
    for i, e in enumerate(events):
        eps, eps4 = e["eps"], lag(i, 4, "eps")
        rev, rev4 = e["rev"], lag(i, 4, "rev")
        eps_yoy = ((eps - eps4) / abs(eps4)
                   if (eps is not None and eps4 is not None
                       and eps4 > 0) else None)
        rev_yoy = (rev / rev4 - 1.0
                   if (rev is not None and rev4 is not None
                       and rev4 > 0) else None)
        gm = (e["gp"] / rev) if (e["gp"] is not None and rev) else None
        gp4, rev4b = lag(i, 4, "gp"), lag(i, 4, "rev")
        gm4 = (gp4 / rev4b) if (gp4 is not None and rev4b) else None
        gm_chg = (gm - gm4) if (gm is not None
                                and gm4 is not None) else None
        j = bisect.bisect_right(
            ords, date.fromisoformat(e["filed"]).toordinal())
        if j < n:
            live.append({"j": j, "eps_yoy": eps_yoy,
                         "rev_yoy": rev_yoy, "gm_chg_yoy": gm_chg})
    if not live:
        return None
    age = [None] * n
    ey = [None] * n
    ry = [None] * n
    gm = [None] * n
    li = 0
    for t in range(n):
        while li < len(live) and live[li]["j"] <= t:
            li += 1
        if li > 0:
            f = live[li - 1]
            age[t] = t - f["j"]
            ey[t] = f["eps_yoy"]
            ry[t] = f["rev_yoy"]
            gm[t] = f["gm_chg_yoy"]
    return {"age": age, "eps_yoy": ey, "rev_yoy": ry,
            "gm_chg_yoy": gm}


# ------------------------------------------------- Johnny's indicator
# Buy/sell signal dates for the Finance chart, computed nightly here
# (added 2026-11-22; formula settled by Johnny, 2026-11-22, after two
# research rounds against this file's own history; the buy side's
# price condition was revised later the same day — see BUY below).
# Pure Python: the workflow installs only `requests`.
#
# BUY (every condition, the same day):
#   stocks:          RSI(14) <= 30, VIX >= 25, drawdown <= -30%,
#                    PEG <= 1 — and where PEG is undefined, a
#                    deeper drawdown <= -40% stands in for the
#                    PEG check
#   SPX/IXIC/GOLD/BTC (no earnings exist, no P/E array): the same
#                    without PEG — never presented as PEG-checked.
#                    Index split (2026-11-23; Johnny's adoption of
#                    the indicator-classes study, section 5): SPX
#                    and IXIC buy at drawdown <= -25% — at -30% the
#                    indexes sat near-silent (SPX's ten career buys
#                    all landed Oct 2008-Mar 2009), while at -25%
#                    both clear the reliability bar individually
#                    (validation capture 33% -> 100%, median 1y
#                    +23.5%; the wider line adds 2020-03-12 on both
#                    indexes, 2022-09-30 on SPX and 2008-09-17 on
#                    IXIC). GOLD, BTC and the band instruments keep
#                    the -30% line exactly.
# Drawdown is the close against the trailing 2-year high — close /
# max(close over the trailing 504 bars, today included) - 1. It
# replaced the buy side's close <= 200-week MA condition on
# 2026-11-22 (Johnny's D1 adoption, after the drawdown study): on
# 2015-2026 the D1 form fired 112 buy episodes at a +51.1% median
# 1y forward return, against the settled form's 100 episodes at
# +46.7%. Later the same day Johnny switched the buy side to the
# combined form — D1's rule plus the drawdown study's D3 stand-in
# above (the -40% line wherever PEG cannot compute): on
# 2015-2026 the combined form fired 212 buy episodes at a +47.2%
# median 1y forward return, capturing 13.3% of major lows
# against D1's 6.8%; he took the breadth after living with D1's
# sparsity (COST, LLY and TSLA hold no D1 buy in their entire
# history). The SELL side below is unchanged and still uses the
# 200-week average, which is still computed for it.
# Quality door (added 2026-11-23; Johnny's adoption of candidate
# C1 from the indicator research study of the same day): a second,
# shallower buy door for stocks too strong to ever fall 30% —
# RSI(14) <= 30, VIX >= 25, drawdown <= -20%, close BELOW the
# 200-week average, PEG defined and <= 2 (Lynch's warning line as
# the cap). It unions with the buy above: either door marks the
# day. PEG-class names only — where PEG cannot be calculated the
# door never opens (it has no stand-in leg), and the benchmarks
# and band instruments, which carry no P/E array, are never
# quality-door days. In the study (2015-2026, this file's own
# history) the door added 90 buy episodes universe-wide; the
# added episodes on Johnny's 19 earned a +30.6% median 1y
# forward return against the main door's +31.2%, and it is the
# only tested door that has ever put buy dots on WMT (5
# episodes, on its May-June 2022 low).
# Score dots (added 2026-11-23; Johnny's adoption of the union
# the graded-score study pointed to): beside the gate, each day
# also carries the 100-point Buy Opportunity Score — drawdown
# depth 30 (steps at 15/20/25/30/35/40%), daily RSI(14) 20,
# valuation 25 (PEG tiers 0.75/1.00/1.25/1.50/2.00), distance
# below the 200-week average 15, VIX 10 as a bonus that can
# never block. Where PEG cannot compute, the valuation leg
# falls back to the gate's own stand-in: the PEG <= 1 tier's
# 22 points only when the drawdown is at least -40%, else 0 —
# one rule for every series, benchmarks and band instruments
# included. Days scoring 85 or higher that are not already gate
# buy days are emitted as "score_buys", a dot class of their
# own. In the graded-score study (2015-2026, this file's own
# history) the >= 85 days beat the gate alone on Johnny's 19 at
# every horizon (median 1y +43.0% vs +31.2%, 2y +166.4% vs
# +112.1%, capture 15.9% vs 13.0%, false share 58% vs 67%),
# and the follow-up check priced the union — every gate dot
# kept, the >= 85-only days added — above either set alone
# (117 episodes on the 19, median 1y +37.5%, capture 20.3%,
# false 61%). The sell side has no score: the study's sell
# score ordered nothing and is not used.
# Earnings door and veto (added 2026-11-23; Johnny's adoption
# of study #6's two clearing candidates, same day): for the 19
# earnings-universe stocks only, two rules ride on the gate,
# both read off the point-in-time earnings events built below
# (an event is the latest print once its filing is public; its
# age is the trading days since it became tradable):
#   B1 good-print buy door — a day is ALSO a buy day when
#     RSI(14) <= 30, VIX >= 25, drawdown <= -20%, and the
#     latest print is at most 90 trading days old with EPS and
#     revenue both up year over year. The door unions with the
#     gate above; it has no PEG leg and no 200-week-average
#     condition, exactly as studied. In the study the door
#     raised validation buy capture on the pure operators
#     0.304 -> 0.391 and on the asset-holders 0.286 -> 0.571,
#     put COST and GOOGL over the reliability bar, and took
#     NVDA off it (its two added episodes are both false).
#   S4 clean-print sell veto — a sell episode (a contiguous
#     run of sell days) is suppressed whole when, on its first
#     day, the latest print is at most 126 trading days old
#     and clean on all three legs: EPS YoY >= 0, revenue
#     YoY >= 0, gross-margin change YoY >= 0. In the study
#     the veto removed 20 of the control's 28 validation
#     operator sell episodes — every one of them false — and
#     no captured episode in either era. It prunes false
#     sells; the sells that survive still capture nothing,
#     and the veto creates no sell signal of its own.
#   R2 rotation veto (added 2026-11-23; Johnny's adoption of
#     sell study #2's one passing candidate, from the family
#     he named himself — sector cycles): a sell episode is
#     also suppressed whole when the name's sector is
#     rotating UP on the episode's first day. The regime is
#     the study's exact construction: RS = the sector ETF's
#     adjusted close / the SPX close (the SPX close carried
#     forward onto the ETF's own calendar); a sector is UP
#     when its RS line sits above its own trailing 200-day
#     average and RS is higher than 63 trading days earlier,
#     DOWN when below and lower, MIXED otherwise, and
#     undefined until the 200-day average exists. The regime
#     in force on a name's date is the ETF calendar's latest
#     value on or before that date. Each of the 19 maps to
#     one ETF (see _SECTOR_ETF_OF below): semiconductors to
#     SMH, technology to XLK, staples to XLP, healthcare to
#     XLV, financials to XLF, discretionary to XLY,
#     industrials to XLI. In the study (validation era, the
#     19) 19 of the gate's 29 sell episodes fired into UP
#     sectors and those names rose a median +82.3% in the
#     following year; suppressing them leaves 10 episodes
#     at +21.1% / +25.3% forward 1y / 2y against the
#     control's +25.9% / +49.4%. The honest limit stands:
#     the kept sells still rose — the veto removes the
#     disaster, it does not create a good sell, and it
#     creates no sell signal of its own. The study tested
#     the 19 only, so no other series carries the veto;
#     buys are untouched.
# Names the earnings family cannot see stay untouched: SPX,
# IXIC, GOLD, BTC and the band/commodity series have no
# earnings at all; NBIS and TSM file no usable quarterly
# facts in EDGAR's standardized data; JPM reports no gross
# margin (banks do not), so S4 can never fire on it; ASST's
# prints carry no computable EPS year-over-year change, and
# the gate itself still cannot fire on ASST (its history is
# shorter than the 1,000 closes the 200-week average needs).
# Preferred zones (added 2026-11-23; Johnny's settled STRC/
# SATS buy formula, from the preferred-formula studies of the
# same day): the two $100-stated-value preferreds — STRC
# (Strategy) and SATS (Strive) — do not take the gate above at
# all on the buy side. Their buy dots are discount zones below
# the $100 stated value, the discount alone deciding (no RSI,
# VIX, drawdown, PEG or any other leg, and no steering-wheel
# guard — Johnny considered the guard and rejected it):
# Shallow fires on the first close <= $99, Deep on the first
# close <= $95, Distress on the first close <= $85 — one dot
# per zone entry, the zones independent, so a single day's
# gap can enter several zones at once (SATS entered Shallow
# and Deep on its listing day). A zone re-arms only after a
# close back above the next boundary up: Shallow on a close
# >= $100, Deep on a close > $99, Distress on a close > $95.
# On the history the studies scored (through 2026-11-20) the
# rule dots 10 STRC days (Shallow 4, Deep 5, Distress 1) and
# 2 SATS days. The SELL side is NOT replaced: no preferred
# sell rule has been decided, so the preferreds keep the
# no-PEG gate sell below — which cannot fire while their
# 200-week average is undefined (0 defined days on both
# series today) — and no sell rule is invented here in the
# meantime. The >= 85 score never applies to them either
# (see compute_score_buy_days): their buy dots are the zone
# dots alone.
# SELL (every condition held for 5 consecutive trading days; the
# signal is live from the 5th day through the end of the run):
#   stocks:          RSI(14) > 70, VIX < 15, PEG >= 2,
#                    close >= 200-week MA x 1.50
#   benchmarks:      the same without PEG.
# PEG = P/E / growth, growth the mean of the three most recent
# year-over-year EPS growth rates (252 trading days apart, EPS =
# close / P/E), in percent, capped at 25 (Lynch's ranges unadjusted);
# PEG is undefined unless EPS > 0 at all four points and growth > 0.
# Where PEG is undefined no SELL fires that day; on the BUY side
# the -40% drawdown stands in for the PEG check instead (above).
# The 200-week average is the mean of the last 1,000 closes including
# today; RSI(14) is Wilder's; the VIX is aligned point-in-time (the
# last VIX close on or before the series' own date).
#
# Adopted package (2026-12-11; Johnny's adoption of the indicator
# improvement programme and the sell-side study of the same day):
# for every series OUTSIDE the earnings universe (EARNINGS_KEYS),
# two changes to the rules above —
#   * the buy gate's panic leg rises from VIX >= 25 to VIX >= 30,
#     in every door (the tournament's T3b: on the study's universe
#     the stricter gate returned +2,156% per dollar against the
#     base gate's +1,802%, passing in both halves of the history,
#     and it improved every class of stock tested);
#   * the SELL rule above is replaced by the triggered rule the
#     sell study named X2: a series ARMS on the first day of a run
#     of days whose close stands at or above 2.0x its 200-week
#     average, and the sell dot fires on the first later close
#     below the lowest low of the prior 10 bars — the first crack
#     after the stretch. The arm lapses after 63 bars, or when
#     the close falls back under 1.3x the average. On the study's
#     universe X2 printed 657 sell days in 635 episodes and
#     called 23.9% of tops (a fall of 20% or more within 126 bars
#     before any 10% rise) against the rule above's 15.6% on 841
#     days in 160 episodes.
# The earnings universe (EARNINGS_KEYS — Johnny's 22) keeps the
# rules above exactly: its dots also carry the B1 door and the
# S4/R2 vetoes, whose inputs are not in this file, and every
# programme measurement held those names at their served dots.
# The score is untouched: the >= 85 score days are still drawn,
# never traded (the programme's score-80 trading candidate was
# NOT adopted), and a day the stricter gate no longer buys can
# now appear among the score days — the score's standing
# definition (85 or more, and not a gate buy day) applied to the
# new gate, nothing more. The preferreds' sell side passes to
# the triggered rule with everything else: their 200-week
# average is still undefined, so no sell can fire on them
# either way today.

_SIGNAL_NO_PEG_KEYS = {"SPX", "IXIC", "GOLD", "BTC"} | BAND_KEYS \
    | PREFERRED_KEYS
# The index class inside the no-PEG keys: SPX and IXIC buy at the
# wider -25% drawdown line (see the index split note above); every
# other no-PEG key keeps -30%.
_SIGNAL_INDEX_KEYS = {"SPX", "IXIC"}
_SIGNAL_PERSIST = 5

# The R2 rotation veto's sector map (sell study #2, verbatim):
# each of Johnny's 19 to the one sector ETF whose relative-
# strength regime can veto its sell episodes. The study tested
# these 19 only — no other series is mapped, so no other series
# carries the veto. (XLE sits in the study's ETF family but no
# name maps to it, so the run never fetches it.)
_SECTOR_ETF_OF = {
    "NVDA": "SMH", "AMD": "SMH", "MU": "SMH", "TSM": "SMH",
    "GOOGL": "XLK", "PLTR": "XLK", "MSTR": "XLK", "AAOI": "XLK",
    "NBIS": "XLK", "CIFR": "XLK", "IREN": "XLK", "ASST": "XLK",
    "SPCX": "XLK",
    "WMT": "XLP", "COST": "XLP", "LLY": "XLV", "JPM": "XLF",
    "TSLA": "XLY", "WM": "XLI",
}
_SECTOR_ETFS = sorted(set(_SECTOR_ETF_OF.values()))


def _sig_ma200w(closes):
    out = [None] * len(closes)
    total = 0.0
    for i, v in enumerate(closes):
        total += v
        if i >= 1000:
            total -= closes[i - 1000]
        if i >= 999:
            out[i] = total / 1000.0
    return out


def _sig_drawdown(closes):
    """Drawdown from the trailing 2-year high, per bar: closes[i] /
    max(close over the trailing 504 bars, today included) - 1.
    Defined on every bar (early bars use the bars available)."""
    out = [None] * len(closes)
    window = deque()
    for i, v in enumerate(closes):
        while window and closes[window[-1]] <= v:
            window.pop()
        window.append(i)
        if window[0] <= i - 504:
            window.popleft()
        out[i] = v / closes[window[0]] - 1.0
    return out


def _sig_rsi(closes, period=14):
    n = len(closes)
    out = [None] * n
    if n <= period:
        return out
    gain = []
    loss = []
    for i in range(1, n):
        d = closes[i] - closes[i - 1]
        gain.append(d if d > 0 else 0.0)
        loss.append(-d if d < 0 else 0.0)
    ag = sum(gain[:period]) / period
    al = sum(loss[:period]) / period

    def r(ag, al):
        if al == 0:
            return 100.0
        return 100.0 - 100.0 / (1.0 + ag / al)

    out[period] = r(ag, al)
    for i in range(period, len(gain)):
        ag = (ag * (period - 1) + gain[i]) / period
        al = (al * (period - 1) + loss[i]) / period
        out[i + 1] = r(ag, al)
    return out


def _sig_peg(bars, pe):
    """PEG per bar (None where undefined). pe aligns 1:1 with bars."""
    n = len(bars)
    out = [None] * n
    if not pe or len(pe) != n:
        return out
    eps = [None] * n
    for i in range(n):
        p = pe[i]
        if p is not None and p > 0:
            eps[i] = bars[i][4] / p
    Y = 252
    for i in range(3 * Y, n):
        e0, e1, e2, e3 = eps[i], eps[i - Y], eps[i - 2 * Y], eps[i - 3 * Y]
        if any(e is None or e <= 0 for e in (e0, e1, e2, e3)):
            continue
        g = ((e0 / e1 - 1) + (e1 / e2 - 1) + (e2 / e3 - 1)) / 3.0 * 100.0
        if g <= 0:
            continue
        if g > 25.0:
            g = 25.0
        p = pe[i]
        if p is None or p <= 0:
            continue
        out[i] = p / g
    return out


# The preferreds' zone rules (see the Preferred zones note
# above compute_indicator_signals): (entry close, re-arm test)
# per zone, in Shallow / Deep / Distress order. A zone fires
# on the first close at or below its entry while armed, then
# disarms; it re-arms only on a close back above the next
# boundary up — Shallow at par itself (>= $100), Deep above
# the Shallow entry (> $99), Distress above the Deep entry
# (> $95).
_PREFERRED_ZONE_RULES = (
    (99.0, lambda c: c >= 100.0),
    (95.0, lambda c: c > 99.0),
    (85.0, lambda c: c > 95.0),
)


def _preferred_zone_buys(dates, closes):
    """Buy dates for STRC/SATS under Johnny's settled preferred
    formula: one dot per entry into each discount zone below
    the $100 stated value. The zones are independent — a day
    that gaps through two zones enters both — and every zone
    starts armed, so a series that lists below a boundary
    (SATS listed at $94.61) enters its zones on its first bar."""
    out = []
    for entry, rearm in _PREFERRED_ZONE_RULES:
        armed = True
        for i, c in enumerate(closes):
            if armed:
                if c <= entry:
                    out.append(dates[i])
                    armed = False
            elif rearm(c):
                armed = True
    return sorted(out)


def _episode_runs(idxs):
    """Group a sorted index list into its contiguous runs —
    the sell episodes the S4 and R2 vetoes judge whole."""
    runs = []
    for i in idxs:
        if runs and i == runs[-1][-1] + 1:
            runs[-1].append(i)
        else:
            runs.append([i])
    return runs


def _x2_sell_indices(closes, lows, ma):
    """Sell-day indices under the triggered rule (X2) Johnny
    adopted 2026-12-11 — see the Adopted package note above.
    A literal port of the sell study's two-stage construction
    (sells_combos.py's x2 over sells_run.py's two_stage, on
    sells_features.py's features): arm on the first day of a
    run of days whose close stands at or above 2.0x the
    200-week average; while armed, the arm lapses after 63
    bars or on a close back under 1.3x the average, and the
    dot fires on the first close below the lowest low of the
    prior 10 bars. Firing disarms; a fresh arm needs a fresh
    run start."""
    n = len(closes)
    dots = []
    armed_from = None
    prev_arm = False
    for i in range(n):
        ext = None if ma[i] is None else closes[i] / ma[i]
        arm = ext is not None and ext >= 2.0
        if armed_from is not None:
            if i - armed_from > 63 or (ext is not None
                                       and ext < 1.3):
                armed_from = None
            elif i >= 10 and closes[i] < min(lows[i - 10:i]):
                dots.append(i)
                armed_from = None
                continue
        if armed_from is None and arm and not prev_arm:
            armed_from = i
        prev_arm = arm
    return dots


def _sector_rs_regimes(etf_dates, etf_adj, spx_dates, spx_closes):
    """{etf_date: "UP"/"DOWN"/"MIXED"/None} — sell study #2's
    sector regime, reproduced exactly (see the R2 note above).

    RS rides the ETF's own calendar: each ETF bar's RS is its
    adjusted close over the last SPX close on or before its
    date. The 200-day average is the trailing mean of RS,
    defined only where the full 200-bar window exists (a gap
    in RS leaves the average undefined for the whole window
    that contains it — the study's NaN-robust mean). A bar's
    regime is None until that average exists and the bar 63
    back has an RS; UP needs RS above the average and rising
    over those 63 bars, DOWN below and falling, else MIXED."""
    rs = []
    for i, d in enumerate(etf_dates):
        j = bisect.bisect_right(spx_dates, d) - 1
        rs.append(etf_adj[i] / spx_closes[j] if j >= 0 else None)
    out = {}
    total = 0.0
    gaps = 0
    for i, d in enumerate(etf_dates):
        v = rs[i]
        if v is None:
            gaps += 1
        else:
            total += v
        if i >= 200:
            old = rs[i - 200]
            if old is None:
                gaps -= 1
            else:
                total -= old
        if i < 199 or i < 63 or gaps or rs[i - 63] is None:
            out[d] = None
            continue
        ma = total / 200.0
        chg = rs[i] / rs[i - 63] - 1.0
        if rs[i] > ma and chg > 0:
            out[d] = "UP"
        elif rs[i] < ma and chg < 0:
            out[d] = "DOWN"
        else:
            out[d] = "MIXED"
    return out


def _regime_on(etf_dates, regimes, day):
    """The sector regime in force on a name's bar date: the
    ETF calendar's latest regime value on or before that
    date — None included, exactly as the study reads it (an
    undefined day is not UP, so it vetoes nothing)."""
    j = bisect.bisect_right(etf_dates, day) - 1
    if j < 0:
        return None
    return regimes[etf_dates[j]]


def compute_indicator_signals(key, bars, pe, vix_dates, vix_closes,
                              earn=None, sector_regimes=None):
    """(buy_dates, sell_dates) for one daily series. `earn`, when
    given, is the series' earnings_daily_state: the adopted B1
    door unions its days into the buys and the S4 veto suppresses
    its clean-print sell episodes (see the formula notes above).
    Only the 19 earnings-universe stocks ever receive one.
    `sector_regimes`, when given, is the series' sector ETF
    calendar and regime map: the adopted R2 rotation veto
    suppresses its sell episodes that open in an UP regime.
    Only the same 19 stocks — the study's mapped names — ever
    receive one. Series outside EARNINGS_KEYS run the adopted
    2026-12-11 package instead (see the Adopted package note
    above): the gate's panic leg at VIX >= 30 and the
    triggered X2 sell rule; the earnings universe keeps the
    settled gate and sell rule whole."""
    dates = [b[0] for b in bars]
    closes = [float(b[4]) for b in bars]
    lows = [float(b[3]) for b in bars]
    n = len(closes)
    # The adopted package (2026-12-11 — see the note above):
    # outside the earnings universe the panic leg is VIX >= 30
    # and the sells are the triggered X2 rule; the earnings
    # universe keeps the settled forms whole.
    pkg = key not in EARNINGS_KEYS
    vix_buy_min = 30 if pkg else 25
    # STRC/SATS: the preferred zone formula replaces the gate
    # on the buy side (see the Preferred zones note above).
    # The gate loop below still runs for them — their sell
    # side is the gate's no-PEG sell, exactly as staged — and
    # its buy result is discarded at the return.
    zone_buy = _preferred_zone_buys(dates, closes) \
        if key in PREFERRED_KEYS else None
    ma = _sig_ma200w(closes)
    rsi = _sig_rsi(closes)
    dd = _sig_drawdown(closes)
    peg = None if key in _SIGNAL_NO_PEG_KEYS else _sig_peg(bars, pe)
    buy = []
    sell_idx = []
    run = 0
    for i in range(n):
        if ma[i] is None or rsi[i] is None:
            run = 0
            continue
        j = bisect.bisect_right(vix_dates, dates[i]) - 1
        if j < 0:
            run = 0
            continue
        vix = vix_closes[j]
        if key in _SIGNAL_NO_PEG_KEYS:
            dd_line = -0.25 if key in _SIGNAL_INDEX_KEYS else -0.30
            is_buy = rsi[i] <= 30 and vix >= vix_buy_min \
                and dd[i] <= dd_line
            is_sell = rsi[i] > 70 and vix < 15 and closes[i] >= ma[i] * 1.50
        else:
            if peg[i] is not None:
                peg_ok = peg[i] <= 1
                is_sell = (rsi[i] > 70 and vix < 15
                           and closes[i] >= ma[i] * 1.50
                           and peg[i] >= 2)
            else:
                # PEG undefined: the deeper drawdown stands in for
                # the buy side's PEG check (the combined form); the
                # sell side still requires a defined PEG >= 2, so
                # no sell can fire or persist through this day.
                peg_ok = dd[i] <= -0.40
                is_sell = False
            is_buy = (rsi[i] <= 30 and vix >= vix_buy_min
                      and dd[i] <= -0.30 and peg_ok)
            if not is_buy and peg[i] is not None and peg[i] <= 2.0:
                # The quality door (see the formula notes above
                # compute_indicator_signals): the same oversold
                # and panic legs at a shallower drawdown, the
                # close below its 200-week average, and a defined
                # PEG at or under Lynch's warning line of 2. A day
                # whose PEG is undefined — the -40% stand-in days
                # included — never opens this door.
                is_buy = (rsi[i] <= 30 and vix >= vix_buy_min
                          and dd[i] <= -0.20 and closes[i] < ma[i])
        if is_buy:
            buy.append(dates[i])
        run = run + 1 if is_sell else 0
        if run >= _SIGNAL_PERSIST:
            sell_idx.append(i)
    if pkg:
        # The triggered sell rule replaces the persistence run
        # the loop just tracked (the loop's sell side is kept
        # only because the earnings universe still sells by it).
        sell_idx = _x2_sell_indices(closes, lows, ma)
    if earn is not None:
        # B1 good-print door: its own pass, exactly as studied —
        # no 200-week-average condition and no PEG leg, so it is
        # not subject to the gate loop's ma-defined skip above.
        buy_set = set(buy)
        for i in range(n):
            age = earn["age"][i]
            if age is None or age > 90:
                continue
            ey, ry = earn["eps_yoy"][i], earn["rev_yoy"][i]
            if ey is None or ey <= 0 or ry is None or ry <= 0:
                continue
            if rsi[i] is None or rsi[i] > 30:
                continue
            if dd[i] > -0.20:
                continue
            j = bisect.bisect_right(vix_dates, dates[i]) - 1
            if j < 0 or vix_closes[j] < vix_buy_min:
                continue
            buy_set.add(dates[i])
        buy = sorted(buy_set)
        # S4 clean-print veto: group the sell days into episodes
        # (contiguous runs); an episode whose FIRST day carries a
        # clean print at most 126 trading days old is suppressed
        # whole.
        if sell_idx:
            runs = _episode_runs(sell_idx)
            kept = []
            for r in runs:
                s = r[0]
                age = earn["age"][s]
                ey = earn["eps_yoy"][s]
                ry = earn["rev_yoy"][s]
                gm = earn["gm_chg_yoy"][s]
                clean = (age is not None and age <= 126
                         and ey is not None and ey >= 0
                         and ry is not None and ry >= 0
                         and gm is not None and gm >= 0)
                if not clean:
                    kept.extend(r)
            sell_idx = kept
    if sector_regimes is not None and sell_idx:
        # R2 rotation veto: group the surviving sell days into
        # episodes; an episode whose FIRST day falls in a sector
        # rotating UP is suppressed whole — the study's exact
        # split (its kept/dropped sets were episodes classified
        # by the regime at the start). Runs after S4: both
        # vetoes remove whole episodes from the same grouping,
        # so the surviving set is the union of their removals
        # in either order.
        etf_dates, regimes = sector_regimes
        kept = []
        for r in _episode_runs(sell_idx):
            if _regime_on(etf_dates, regimes, dates[r[0]]) != "UP":
                kept.extend(r)
        sell_idx = kept
    if zone_buy is not None:
        buy = zone_buy
    return buy, [dates[i] for i in sell_idx]


_SIGNAL_SCORE_STRONG = 85


def compute_score_buy_days(key, bars, pe, vix_dates, vix_closes):
    """Dates whose Buy Opportunity Score reaches the strong tier
    (85 of 100) — the graded-score study's V1 score, reproduced
    exactly (see the Score dots notes above compute_indicator_
    signals). Points: drawdown depth 30 (15/20/25/30/35/40% ->
    5/10/15/20/25/30), RSI(14) 20 (<=25/30/35/40/50 ->
    20/17/13/8/4), valuation 25 (PEG <=0.75/1.00/1.25/1.50/2.00
    -> 25/22/18/14/8, above 2.00 -> 3; where PEG cannot compute,
    22 when the drawdown is at least -40%, else 0 — the same
    stand-in for the no-P/E classes, benchmarks and band
    instruments included), distance from the 200-week average
    15 (deviation <=-30/-20/-10/+10/+25% -> 15/13/10/5/2),
    VIX 10 (>=30/25/20/15 -> 10/8/5/2). A day is scored only
    where the RSI and the 200-week average are defined."""
    if key in PREFERRED_KEYS:
        # The >= 85 score never applies to the preferreds:
        # their buy dots are the L3 zone dots alone (Johnny's
        # settled formula), and the score's legs — PEG stand-in,
        # distance from the 200-week average — have no meaning
        # on a $100-stated-value instrument. The exclusion is
        # stated, not emergent: the score below could not fire
        # for them today anyway (it scores only days where the
        # 200-week average is defined — 0 such days on both
        # series), but it stays excluded when that changes.
        return []
    dates = [b[0] for b in bars]
    closes = [float(b[4]) for b in bars]
    n = len(closes)
    ma = _sig_ma200w(closes)
    rsi = _sig_rsi(closes)
    dd = _sig_drawdown(closes)
    peg = None if key in _SIGNAL_NO_PEG_KEYS else _sig_peg(bars, pe)
    out = []
    for i in range(n):
        if ma[i] is None or rsi[i] is None:
            continue
        depth = -dd[i]
        if depth >= 0.40:
            p_dd = 30
        elif depth >= 0.35:
            p_dd = 25
        elif depth >= 0.30:
            p_dd = 20
        elif depth >= 0.25:
            p_dd = 15
        elif depth >= 0.20:
            p_dd = 10
        elif depth >= 0.15:
            p_dd = 5
        else:
            p_dd = 0
        r = rsi[i]
        if r <= 25:
            p_rsi = 20
        elif r <= 30:
            p_rsi = 17
        elif r <= 35:
            p_rsi = 13
        elif r <= 40:
            p_rsi = 8
        elif r <= 50:
            p_rsi = 4
        else:
            p_rsi = 0
        if key in _SIGNAL_NO_PEG_KEYS or peg[i] is None:
            p_val = 22 if depth >= 0.40 else 0
        elif peg[i] <= 0.75:
            p_val = 25
        elif peg[i] <= 1.00:
            p_val = 22
        elif peg[i] <= 1.25:
            p_val = 18
        elif peg[i] <= 1.50:
            p_val = 14
        elif peg[i] <= 2.00:
            p_val = 8
        else:
            p_val = 3
        dev = closes[i] / ma[i] - 1.0
        if dev <= -0.30:
            p_dev = 15
        elif dev <= -0.20:
            p_dev = 13
        elif dev <= -0.10:
            p_dev = 10
        elif dev <= 0.10:
            p_dev = 5
        elif dev <= 0.25:
            p_dev = 2
        else:
            p_dev = 0
        j = bisect.bisect_right(vix_dates, dates[i]) - 1
        if j < 0:
            p_vix = 0
        else:
            v = vix_closes[j]
            if v >= 30:
                p_vix = 10
            elif v >= 25:
                p_vix = 8
            elif v >= 20:
                p_vix = 5
            elif v >= 15:
                p_vix = 2
            else:
                p_vix = 0
        if p_dd + p_rsi + p_val + p_dev + p_vix >= _SIGNAL_SCORE_STRONG:
            out.append(dates[i])
    return out


def attach_indicator_signals(d_series, d_previous, earn_states=None,
                             sector_data=None):
    """Compute buy/sell dates for every daily series in place.
    `earn_states` maps any of the 19 earnings-universe keys to
    its earnings_daily_state; those series' signals carry the
    adopted B1 door / S4 veto. `sector_data` maps any of the
    same 19 keys to its sector ETF's (dates, regime map); those
    series' signals carry the adopted R2 rotation veto. Where
    a series' gate arrays are
    carried over for this run only (the transient-P/E branch
    below), the carried arrays stand whole — door and veto
    included in what is set aside, exactly as the rest of the
    gate is.

    The VIX series built in this same run is the input; if it is
    somehow absent, the previous file's signals stand untouched.
    A stock with no P/E this run is handled by WHY it has none,
    judged against the previous file:

    - The previous file HAD a pe for it: this run's absence reads
      as a transient EDGAR failure. The previous signals carry,
      filtered to dates its current bars still carry, for THIS
      RUN ONLY, under a WARNING — the file this run writes holds
      no pe for the series, so if the P/E is still missing next
      run the absence reads as structural (below) and the signals
      recompute. The carry can never silently repeat.
    - The previous file had no pe either (or there is no previous
      entry): the absence is structural — the filer's EDGAR facts
      carry no usable USD/shares diluted EPS (an IFRS filer whose
      companyfacts hold totals only, a reported per-share basis
      that does not match the listed price, earnings never
      positive, too little filed history to form a TTM). PEG
      genuinely cannot compute, so the freshly computed signals
      stand: on the buy side they already use the formula's own
      stand-in leg (the deeper -40% drawdown in place of the PEG
      check, inside compute_indicator_signals); no sell can fire
      without a defined PEG, exactly as the formula defines.

    The earlier rule carried the previous signals in BOTH cases,
    which froze a structurally P/E-less series' dots at whatever
    an older input vintage had produced, indefinitely and almost
    silently — TSM served 9 buy days against the 19 the formula
    computes (found 2026-11-22, graded-score study)."""
    vix_entry = d_series.get("VIX") or {}
    vix_bars = vix_entry.get("bars") or []
    if not vix_bars:
        log("  indicator: no VIX series this run — previous signals stand")
        return
    vix_dates = [b[0] for b in vix_bars]
    vix_closes = [float(b[4]) for b in vix_bars]
    total_buy = 0
    total_sell = 0
    total_score = 0
    standin = []
    for key, entry in d_series.items():
        if key == "VIX":
            continue
        bars = entry.get("bars") or []
        if not bars:
            continue
        buy, sell = compute_indicator_signals(
            key, bars, entry.get("pe"), vix_dates, vix_closes,
            earn=(earn_states or {}).get(key),
            sector_regimes=(sector_data or {}).get(key))
        if key not in _SIGNAL_NO_PEG_KEYS and not entry.get("pe"):
            prev = d_previous.get(key) or {}
            if prev.get("pe"):
                have = {b[0] for b in bars}
                buy = [d for d in (prev.get("buy") or []) if d in have]
                sell = [d for d in (prev.get("sell") or []) if d in have]
                log("  WARNING indicator: %s had a P/E last run but "
                    "none this run — previous signals carried for "
                    "THIS RUN ONLY; if the P/E is still missing "
                    "next run, its signals recompute on the "
                    "stand-in leg" % key)
            else:
                standin.append(key)
                log("  indicator: %s has no P/E (none last run "
                    "either) — signals computed on the stand-in "
                    "leg (drawdown <= -40%% stands in for PEG)"
                    % key)
        entry["buy"] = buy
        entry["sell"] = sell
        # Score dots: the >= 85 days that are not already gate
        # buy days (the final buy array above, carry-over
        # included) — the union's second dot class. Computed
        # fresh every run like the gate; where the gate's arrays
        # were carried over for this run only, the score days
        # are still this run's, measured against the carried
        # buy set, so a day is never emitted in both classes.
        buy_set = set(buy)
        entry["score_buys"] = [
            d for d in compute_score_buy_days(
                key, bars, entry.get("pe"), vix_dates, vix_closes)
            if d not in buy_set]
        total_buy += len(buy)
        total_sell += len(sell)
        total_score += len(entry["score_buys"])
    log("Indicator signals: %d buy days, %d sell days across %d series."
        % (total_buy, total_sell, len(d_series) - 1))
    log("Indicator score dots: %d days at score >= %d that are "
        "not already buy days."
        % (total_score, _SIGNAL_SCORE_STRONG))
    if standin:
        log("Indicator: %d series computed on the stand-in leg "
            "(no P/E): %s"
            % (len(standin), ", ".join(sorted(standin))))


# ------------------------------------------------- valuation sentences
# One sentence per name for the Finance page's chart subtitle,
# computed here at build time and baked into the daily file as
# each series' "sentence" field, so the page renders text it
# never computes and verify_market_data.py can recompute-verify
# every figure the way it verifies the dots (Johnny's ruled
# method, 2026-12-05: the Frequency method combined with the
# Story method). Three parts, in order:
#   1. STORY — the single most significant true change, by fixed
#      priority: the name's move against the market when they
#      diverge materially; a momentum break or extreme; on quiet
#      days, the plain state.
#   2. FREQUENCY — always the same measure: for each of the last
#      ~1,250 trading days, the drawdown from the trailing
#      250-day high; the share of those days standing further
#      below their high than today, spoken as a percent of time:
#      "Over the past five years, it has been cheaper than today
#      N% of the time." A name with less history uses the history
#      it has and the clause says "Since it began trading"
#      instead — the degradation lives in the build record, and
#      the clause never claims five years it does not hold.
#   3. INDICATOR — what Johnny's indicator has true to say: a
#      fired signal, the last signal, or no signal.
#   4. WATCH-POINT — what would change the picture: with no
#      active or recent signal, the distance to the governing
#      buy line (the drawdown leg of the main door, measured
#      from the trailing 504-day high on the indicator's own
#      basis — the price leg of the rule, stated as a price,
#      never as a promise that the other legs have lined up);
#      in sell territory, the distance back to the line crossed.
#      A recent signal is itself the watch-point. Treasury
#      names (MSTR, ASST) have no buy line of their own, are
#      judged on Bitcoin, and carry no watch-point.
# The business itself stays out of the sentence by ruling
# (2026-12-05): the sentence carries the complete price
# picture; Johnny's Stock Checklist, directly below on the
# page, carries the business.
# Guards: no leading verdict word; the standing never overrides
# the indicator — a cheap standing with no buy signal states
# both facts in their own clauses. Every phrase is a template
# keyed to a computed state; where no template matches, the
# plain form runs. Language: active, precise, common words —
# "long-term average" for the 200-day mean (the readout carries
# the official label), no intensifier doing a number's job, no
# idiom that replaces a fact.
# COMPLETENESS (Johnny, 2026-12-05): every series in the census
# carries a sentence — every ticker, index, everything. The VIX
# was the one exclusion ("an input, never a target"); that
# exclusion is retired. The VIX has its own form
# (compute_vix_sentence): the week's volatility move read
# against the index, the share of five years' closes that were
# higher than today, the word of Johnny's investment
# framework — the week's direction sets it to building or
# deploying cash (computed by _thermostat_cash — the
# page's own mapping) — and the end of the dial the VIX is
# travelling toward as its watch-point. verify_market_data.py
# enforces the law: a series
# with no sentence fails the publish.

_SENT_MONTHS = ["January", "February", "March", "April", "May",
                "June", "July", "August", "September", "October",
                "November", "December"]
_SENT_TREASURY_KEYS = {"MSTR", "ASST"}
_SENT_NO_SENTENCE_KEYS = set()  # emptied 2026-12-05: every series
# carries a sentence, the VIX included (its own form, below)
_SENT_DISPLAY = {"LLY": "Lilly", "BRK.B": "Berkshire Hathaway"}


def _sent_display_name(key, entry):
    if key in _SENT_DISPLAY:
        return _SENT_DISPLAY[key]
    name = (entry.get("name") or key).split(" (")[0].split(" / ")[0]
    return name


def _sent_features(bars):
    """The sentence engine's measures for one series, from its
    closes alone — the single computation verify_market_data.py
    recomputes against."""
    closes = [float(b[4]) for b in bars]
    if not closes:
        return None
    dds = []
    for i, c in enumerate(closes):
        h = max(closes[max(0, i - 249):i + 1])
        dds.append(c / h - 1.0)
    win = dds[-1250:]
    today = dds[-1]
    cheaper = sum(1 for x in win if x < today - 0.0005)
    ma200 = (sum(closes[-200:]) / 200.0) if len(closes) >= 200 else None
    # The indicator's own drawdown basis: the trailing 504-day
    # high (_sig_drawdown) — the buy-line distances below are
    # measured on the same basis the dots are drawn from.
    hi504 = max(closes[-504:])
    return {
        "close": closes[-1],
        "dd": today,
        "dd504": closes[-1] / hi504 - 1.0,
        "hi504": hi504,
        "ma200w": _sig_ma200w(closes)[-1],
        "pct": int(round(100.0 * cheaper / len(win))),
        "sample": len(win),
        "vs200": (closes[-1] / ma200 - 1.0) if ma200 else None,
        "rsi": _sig_rsi(closes)[-1],
        "ret5": (closes[-1] / closes[-6] - 1.0) if len(closes) >= 6 else None,
    }


def _sent_buy_line(key, f):
    """The governing buy line's price for the watch-point, from
    the same rule machinery that draws the dots: the drawdown
    leg of the main door — 25% below the trailing 504-day high
    for the indexes, 30% below it for every other ruled name.
    For the preferreds the line is the next zone entry below
    the close (99 / 95 / 85 against the $100 stated value).
    Treasury names have no line of their own: None."""
    if key in _SENT_TREASURY_KEYS or key in _SENT_NO_SENTENCE_KEYS:
        return None
    if key in PREFERRED_KEYS:
        below = [z for z in (99.0, 95.0, 85.0) if z < f["close"]]
        return below[-1] if below else None
    depth = 0.25 if key in _SIGNAL_INDEX_KEYS else 0.30
    return (1.0 - depth) * f["hi504"]


def _sent_pct(x):
    """A fraction as a whole percent, no decimals: '37%'."""
    return "%d%%" % int(round(abs(x) * 100.0))


def _sent_pct1(x):
    """A weekly move as a percent with one decimal where it
    matters: '4.5%', whole where the decimal is zero ('5%')."""
    v = abs(x) * 100.0
    out = "%.1f" % v
    if out.endswith(".0"):
        out = out[:-2]
    return out + "%"


def _sent_date_long(iso, with_year):
    y, m, d = iso.split("-")
    out = "%s %d" % (_SENT_MONTHS[int(m) - 1], int(d))
    return out + (", %s" % y if with_year else "")


def _sent_month_year(iso, current_year):
    y, m, _d = iso.split("-")
    if y == current_year:
        return "in %s" % _SENT_MONTHS[int(m) - 1]
    return "in %s %s" % (_SENT_MONTHS[int(m) - 1], y)


# ------------------------------------------------------------- the VIX
# The VIX's sentence, in the same four-part grammar on measures
# true of a volatility index. Its frequency measure is the share
# of the past five years' closes (the same last-1,250 window)
# on which the VIX closed HIGHER than today — higher is the
# direction that reads naturally for a level whose meaning is
# its own height: a small share means today stands high. Its
# system's word is Johnny's investment framework, which the
# VIX itself drives: the clause states what the framework is
# doing — building cash as the VIX falls toward the 30% cap,
# deploying it as the VIX rises toward the 5% floor — and
# its watch-point is the ruled end of the dial in the
# direction of travel.

def _thermostat_shape(v):
    """The page thermostat's S-curve: finance.html's cashShape,
    1 / (1 + exp((VIX - 22.5) / 3.5))."""
    import math
    return 1.0 / (1.0 + math.exp((float(v) - 22.5) / 3.5))


def _thermostat_cash(vix):
    """The cash share (percent, unrounded) the page's VIX cash
    thermostat holds at a VIX level — finance.html's
    cashFor(clampV(v)) ported line for line: the one function
    that drives the tool's curve, readout, bars and live Now
    pill. The logistic S is rescaled to pass exactly through
    the ruled ends (30% cash at a VIX of 5, 5% cash at a VIX of
    35; the middle lands where the curve puts it — 17.2% at
    22.5), and the level is clamped to [5, 35] first, exactly
    as the page clamps its live value. This port is the only
    copy of the rule the sentence engine may use — the
    sentence's number must be the number the page's own tool
    shows for the same close."""
    v = min(35.0, max(5.0, float(vix)))
    return 5.0 + 25.0 * (_thermostat_shape(v)
                         - _thermostat_shape(35.0)) \
        / (_thermostat_shape(5.0) - _thermostat_shape(35.0))


def _sent_thermostat_pct(vix):
    """The thermostat's cash share as the page displays it: a
    whole percent, rounded half up (the page's Math.round)."""
    import math
    return int(math.floor(_thermostat_cash(vix) + 0.5))


def _sent_vix_level(x):
    """A VIX level as the page shows it: one decimal, rounded
    half up (the page's fmtV)."""
    import math
    return "%.1f" % (math.floor(float(x) * 10.0 + 0.5) / 10.0)


def compute_vix_sentence(entry, bench):
    """The VIX's sentence. `bench` is the SPX features dict —
    the story reads the week's VIX move against the index's
    week — or None. Returns None only where the bars cannot
    carry a sentence at all."""
    bars = entry.get("bars") or []
    closes = [float(b[4]) for b in bars]
    if len(closes) < 6:
        return None
    today = closes[-1]
    ret5 = today / closes[-6] - 1.0
    win = closes[-1250:]
    higher = sum(1 for c in win if c > today)
    pct = int(round(100.0 * higher / len(win)))
    parts = []

    # ---- 1. story: the week's move, read against the index ----
    story = None
    if bench is not None and bench.get("ret5") is not None \
            and abs(ret5) >= 0.08:
        s = bench["ret5"]
        move = ("The VIX %s %s this week"
                % ("rose" if ret5 > 0 else "fell",
                   _sent_pct1(ret5)))
        if s <= -0.005:
            story = move + (" while the index fell %s."
                            % _sent_pct1(s))
        elif s >= 0.005:
            story = move + (" while the index rose %s."
                            % _sent_pct1(s))
        else:
            story = move + " while the index was nearly unchanged."
    if story is None:
        if abs(ret5) >= 0.05:
            story = ("The VIX %s %s this week."
                     % ("rose" if ret5 > 0 else "fell",
                        _sent_pct1(ret5)))
        else:
            story = ("A quiet week: the VIX stands at %s."
                     % _sent_vix_level(today))
    parts.append(story)

    # ---- 2. frequency: how rarely it has closed higher ----
    span = "Over the past five years" if len(win) >= 1000 \
        else "Since it began trading"
    only = "only " if pct <= 25 else ""
    freq = ("%s, the VIX has closed higher than today %s%d%% "
            "of the time." % (span, only, pct))
    if pct >= 70:
        freq = ("%s, the VIX has closed higher than today %d%% "
                "of the time \u2014 today is one of its lowest "
                "levels in that span." % (span, pct))
    elif 40 <= pct <= 60:
        freq = ("%s, the VIX has closed higher than today %d%% "
                "of the time \u2014 the middle of its range."
                % (span, pct))
    parts.append(freq)

    # ---- 3 + 4. the framework's word, with its watch-point ----
    # The clause reads the week's DIRECTION (Johnny, 2026-12-05):
    # the framework is Johnny's investment framework, and what
    # it is doing follows the dial's travel — a falling VIX
    # moves the cash share up toward its 30% cap at a VIX of 5
    # (building cash); a rising VIX moves it down toward its
    # 5% floor at a VIX of 35 (deploying cash). The watch-point
    # is the end the dial is travelling toward. The level word
    # (high / low) keys off the same higher-share the frequency
    # clause states: at most a quarter of closes higher reads
    # high; at least 70% higher reads low. A week whose move
    # rounds to 0.0% at the sentence's own precision is flat
    # and degrades to the level statement. At the end the dial
    # already rests on, the clause says so instead of pointing
    # at the end it cannot pass.
    cash = _sent_thermostat_pct(today)
    if abs(ret5) < 0.0005:
        parts.append("At this level, Johnny's investment "
                     "framework holds %d%% cash." % cash)
    elif ret5 < 0:
        if today <= 5.0:
            parts.append("The VIX is at the bottom of its "
                         "dial, so Johnny's investment framework "
                         "holds its most cash \u2014 %d%% \u2014 "
                         "and can build no more until the VIX "
                         "rises." % cash)
        else:
            if pct <= 25:
                lead = "The VIX is high and coming down"
            elif pct >= 70:
                lead = "The VIX is low and coming down"
            else:
                lead = "The VIX is coming down"
            parts.append("%s, so Johnny's investment framework "
                         "is building cash \u2014 %d%% now, "
                         "rising toward 30%% if the VIX falls "
                         "to 5." % (lead, cash))
    else:
        if today >= 35.0:
            parts.append("The VIX is at the top of its dial, "
                         "so Johnny's investment framework "
                         "holds its least cash \u2014 %d%% \u2014 "
                         "and can deploy no more until the VIX "
                         "falls." % cash)
        else:
            if pct <= 25:
                lead = "The VIX is high and rising"
            elif pct >= 70:
                lead = "The VIX is low and rising"
            else:
                lead = "The VIX is rising"
            parts.append("%s, so Johnny's investment framework "
                         "is deploying cash \u2014 %d%% now, "
                         "falling toward 5%% if the VIX rises "
                         "to 35." % (lead, cash))
    return " ".join(parts)


def compute_valuation_sentence(key, entry, bench):
    """The one-sentence valuation for one daily series. `bench`
    is the SPX features dict (the page's market benchmark) or
    None. Every series carries a sentence; None comes back only
    where a series' bars cannot carry one. The VIX has its own
    form (compute_vix_sentence)."""
    if key in _SENT_NO_SENTENCE_KEYS:
        return None
    if key == "VIX":
        return compute_vix_sentence(entry, bench)
    bars = entry.get("bars") or []
    f = _sent_features(bars)
    if f is None:
        return None
    name = _sent_display_name(key, entry)
    is_index = key in _SIGNAL_INDEX_KEYS
    subject = "The index" if is_index else name
    dd = f["dd"]
    parts = []

    # ---- 1. story ----
    story = None
    if bench is not None and not is_index:
        if (f["ret5"] is not None and bench["ret5"] is not None
                and f["ret5"] <= -0.03 and bench["ret5"] >= 0.0):
            story = ("%s fell %s in a week the market rose."
                     % (name, _sent_pct1(f["ret5"])))
        elif (f["ret5"] is not None and bench["ret5"] is not None
                and f["ret5"] >= 0.03 and bench["ret5"] <= 0.0):
            story = ("%s rose %s in a week the market fell."
                     % (name, _sent_pct1(f["ret5"])))
        elif (dd <= -0.15 and bench["dd"] < 0.0
                and dd <= 1.8 * bench["dd"]):
            own = ("the fall is the stock's own, not the market's."
                   if key not in _SIGNAL_NO_PEG_KEYS
                   else "the fall is its own, not the market's.")
            story = ("%s has fallen %s while the index fell %s "
                     "\u2014 %s"
                     % (name, _sent_pct(dd), _sent_pct(bench["dd"]),
                        own))
        elif (f["ret5"] is not None and bench["ret5"] is not None
                and abs(f["ret5"] - bench["ret5"]) >= 0.04):
            story = ("%s %s %s this week while the market %s %s."
                     % (name,
                        "rose" if f["ret5"] >= 0 else "fell",
                        _sent_pct1(f["ret5"]),
                        "rose" if bench["ret5"] >= 0 else "fell",
                        _sent_pct1(bench["ret5"])))
    if story is None:
        if dd >= -0.05 and f["vs200"] is not None and f["vs200"] >= 0.15:
            story = ("%s trades near its high, %s above its "
                     "long-term average."
                     % (subject, _sent_pct(f["vs200"])))
        elif dd >= -0.02:
            if f["ret5"] is not None and abs(f["ret5"]) <= 0.02:
                story = ("A quiet week: %s trades within %s of "
                         "its high."
                         % (name if not is_index else "the index",
                            _sent_pct(dd) if dd < 0 else "0%"))
            else:
                story = ("%s trades within %s of its high."
                         % (subject, _sent_pct(dd) if dd < 0 else "0%"))
        elif f["ret5"] is not None and abs(f["ret5"]) >= 0.05:
            story = ("%s %s %s this week and trades %s below "
                     "its high."
                     % (subject,
                        "rose" if f["ret5"] >= 0 else "fell",
                        _sent_pct1(f["ret5"]), _sent_pct(dd)))
        elif f["ret5"] is not None and abs(f["ret5"]) <= 0.02:
            story = ("A quiet week: %s trades %s below its high."
                     % (name if not is_index else "the index",
                        _sent_pct(dd)))
        else:
            story = ("%s trades %s below its high."
                     % (subject, _sent_pct(dd)))
    parts.append(story)

    # ---- 2. frequency ----
    if f["sample"] >= 1000:
        span = "Over the past five years"
    else:
        span = "Since it began trading"
    only = "only " if f["pct"] <= 25 else ""
    freq = ("%s, it has been cheaper than today %s%d%% of the time."
            % (span, only, f["pct"]))
    if f["pct"] >= 70:
        freq = ("%s, it has been cheaper than today %d%% of the "
                "time \u2014 today is one of its most expensive "
                "levels in that span." % (span, f["pct"]))
    elif 40 <= f["pct"] <= 60:
        freq = ("%s, it has been cheaper than today %d%% of the "
                "time \u2014 the middle of its range."
                % (span, f["pct"]))
    parts.append(freq)

    # ---- 3. indicator + watch-point ----
    # The watch-point is a standing element: with no active or
    # recent signal, the sentence states the distance to the
    # governing buy line (the drawdown leg of the main door, on
    # the indicator's own 504-day-high basis). A recent signal
    # is itself the watch-point — the call is live — so no extra
    # clause runs. A name in sell territory states its distance
    # back to the line it crossed (1.5 times its 200-week
    # average, the sell rule's price leg). Treasury names carry
    # no watch-point: no rule of their own governs them.
    last_date = bars[-1][0]
    cur_year = last_date.split("-")[0]
    buys = entry.get("buy") or []
    sells = entry.get("sell") or []
    recent_buy = bool(buys) and (date.fromisoformat(last_date)
                                  - date.fromisoformat(buys[-1])).days <= 45
    recent_sell = bool(sells) and (not buys or sells[-1] > buys[-1]) \
        and (date.fromisoformat(last_date)
             - date.fromisoformat(sells[-1])).days <= 45
    ind = None
    watch = None
    if key in _SENT_TREASURY_KEYS:
        ind = ("Johnny's indicator gives it no buy line of its "
               "own; it is judged on Bitcoin.")
    elif recent_sell:
        ind = ("Johnny's indicator gave its sell signal on %s."
               % _sent_date_long(sells[-1],
                                 sells[-1].split("-")[0] != cur_year))
        if sells[-1] == last_date and f["ma200w"]:
            back = 1.5 * f["ma200w"] / f["close"] - 1.0
            if back < 0:
                watch = ("The line it crossed waits %s below here."
                         % _sent_pct(back))
    elif recent_buy:
        ind = ("Johnny's indicator gave its buy signal on %s."
               % _sent_date_long(buys[-1],
                                 buys[-1].split("-")[0] != cur_year))
    elif buys:
        if f["pct"] >= 70:
            ind = ("Johnny's indicator has not called it cheap "
                   "since %s." % buys[-1].split("-")[0])
        else:
            ind = ("Johnny's indicator last gave its buy signal "
                   "%s." % _sent_month_year(buys[-1], cur_year))
    elif sells:
        ind = "Johnny's indicator gives no buy signal."
    else:
        ind = "Johnny's indicator gives no signal."
    if watch is None and not recent_buy and not recent_sell \
            and key not in _SENT_TREASURY_KEYS:
        line_price = _sent_buy_line(key, f)
        if line_price is not None:
            if f["close"] > line_price:
                dist = line_price / f["close"] - 1.0
                if is_index and f["pct"] <= 25:
                    watch = ("But cheaper than usual is not "
                             "cheap: the buy line is still "
                             "another %s below here."
                             % _sent_pct(dist))
                elif is_index:
                    watch = ("The buy line is still another %s "
                             "below here." % _sent_pct(dist))
                else:
                    watch = ("The buy line waits %s below here."
                             % _sent_pct(dist))
            else:
                watch = ("Its price stands below the buy line, "
                         "but the buy signal has not fired.")
    if ind:
        # The one judgment the engine states in words, keyed to
        # its numbers: price at its high ground (stated in the
        # story clause) while the standing sits in the dearer
        # half — the price is strong, the value is not.
        if (dd >= -0.10 and f["vs200"] is not None
                and f["vs200"] >= 0.15 and f["pct"] > 50
                and key not in _SENT_TREASURY_KEYS):
            ind = ind[:-1] + " \u2014 the price is strong, the value is not."
        parts.append(ind)
    if watch:
        parts.append(watch)
    return " ".join(parts)


def attach_valuation_sentences(d_series):
    """Compute every daily series' sentence in place, after the
    indicator signals attach (the closing clause reads the buy /
    sell arrays). The SPX is the market benchmark for every
    story comparison. A failure here fails the run like a
    signals failure: a file whose sentences are missing or
    half-computed is a truncated record."""
    spx = d_series.get("SPX") or {}
    bench = _sent_features(spx["bars"]) if spx.get("bars") else None
    n = 0
    for key, entry in d_series.items():
        s = compute_valuation_sentence(key, entry, bench)
        if s is None:
            entry.pop("sentence", None)
        else:
            entry["sentence"] = s
            n += 1
    log("Valuation sentences: %d series." % n)


# ------------------------------------------------------------- share snapshots
# og-finance.jpg + og-finance-<TICKER>.jpg: dated snapshots of The
# Chart's own Price view, drawn from the SAME weekly output dict this
# script has just written — the page's default view (Weekly, the
# five-year window, line style) with the page's own maths: SMA(50) and
# SMA(200) over the full series' closes, the window's min/max across
# closes and both averages padded 6%, four gridlines, fmtAxis labels,
# "Mon ’YY" date labels. Colours are the page's constants (price in
# the theme text colour, MA50 #2962FF, MA200 #FF9800). og-finance.jpg
# is the S&P 500 — the instrument the page itself opens on — and each
# of Johnny's 19 stocks gets its own file, which the /s/finance/
# doorways declare as their og:image. Rendering mirrors the Bitcoin
# snapshot's rules: a failure here never touches the data files (they
# are already written), and the previous images stand.

_FIN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
               "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
_FIN_BENCH = {"SPX", "IXIC", "GOLD", "BTC", "VIX"} | BAND_KEYS


def _fin_sma(values, length):
    """The page's sma(): the mean of the last `length` closes,
    defined from index length-1 on."""
    out = [None] * len(values)
    total = 0.0
    for i, v in enumerate(values):
        total += v
        if i >= length:
            total -= values[i - length]
        if i >= length - 1:
            out[i] = total / length
    return out


def _fin_fmt_num(v):
    """The page's fmtNum(): en-US, always two decimals."""
    return format(v, ",.2f")


def _fin_fmt_axis(v):
    """The page's fmtAxis(): a 'k' form at five figures."""
    if abs(v) >= 10000:
        s = "%.1f" % (v / 1000.0)
        if s.endswith(".0"):
            s = s[:-2]
        return s + "k"
    return _fin_fmt_num(v)


def _fin_fmt_date(iso):
    """'Nov 13, 2026' — the Bitcoin snapshot's date form."""
    y, m, d = iso.split("-")
    return "%s %d, %s" % (_FIN_MONTHS[int(m) - 1], int(d), y)


def render_finance_snapshot(key, entry, out_path):
    """Draw one instrument's share snapshot from its weekly series.
    Returns the printed facts, so a check can prove the image and the
    data file tell the same story."""
    from PIL import Image, ImageDraw, ImageFont

    bars = entry["bars"]
    name = entry["name"]
    closes = [b[4] for b in bars]
    ma50 = _fin_sma(closes, 50)
    ma200 = _fin_sma(closes, 200)
    n_all = len(bars)
    count = min(n_all, 260)             # the page's 5Y weekly window
    start, end = n_all - count, n_all - 1

    lo, hi = None, None
    for i in range(start, end + 1):
        for v in (closes[i], ma50[i], ma200[i]):
            if v is not None:
                lo = v if lo is None else min(lo, v)
                hi = v if hi is None else max(hi, v)
    pad = (hi - lo) * 0.06              # the page's 6% headroom
    lo, hi = lo - pad, hi + pad

    last_close = closes[end]
    last_date = bars[end][0]
    date_s = _fin_fmt_date(last_date)
    # The page's dropdown label is name + ticker — except where the
    # name IS the ticker (AMD), where the page's own form doubles it.
    title = name if name == key else "%s (%s)" % (name, key)

    S = 2  # supersample: draw at 2x, downscale for clean lines
    W, H = 1200 * S, 630 * S
    BG = (7, 9, 14)              # the site's dark --bg-color, #07090e
    TEXT = (240, 243, 246)       # --text-color: the price line
    MUTED = (148, 163, 184)      # #94a3b8, the chart's label grey
    MA50C = (41, 98, 255)        # #2962FF
    MA200C = (255, 152, 0)       # #FF9800

    def font(sz, bold=False):
        fname = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
        try:
            return ImageFont.truetype(
                "/usr/share/fonts/truetype/dejavu/" + fname, sz * S)
        except OSError:
            return ImageFont.truetype(fname, sz * S)

    img = Image.new("RGB", (W, H), BG)
    dr = ImageDraw.Draw(img)

    def blend(draw_fn, alpha):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_fn(ImageDraw.Draw(layer), alpha)
        img.paste(Image.alpha_composite(
            img.convert("RGBA"), layer).convert("RGB"), (0, 0))
        return ImageDraw.Draw(img)

    MX = 40 * S
    # ---- header: the instrument, the page's name for itself, the
    # latest close and the week it belongs to ----
    f_title, f_brand = font(33, True), font(16)
    dr.text((MX, 26 * S), title, font=f_title, fill=TEXT)
    dr.text((MX, 74 * S), "Finance & Markets \u2014 johnny-oneal.com",
            font=f_brand, fill=MUTED)
    f_close, f_note = font(30, True), font(13)
    close_s = "$" + _fin_fmt_num(last_close)
    cw = dr.textlength(close_s, font=f_close)
    dr.text((W - MX - cw, 26 * S), close_s, font=f_close, fill=TEXT)
    note_s = "Week ending " + date_s
    nw = dr.textlength(note_s, font=f_note)
    dr.text((W - MX - nw, 68 * S), note_s, font=f_note, fill=MUTED)
    # ---- the line key (the page's chart-key wording) + dated tag ----
    f_key = font(14)
    kx = MX
    for swatch, lab in ((TEXT, "Price"), (MA50C, "50-week average"),
                        (MA200C, "200-week average")):
        dr.rectangle([kx, 112 * S, kx + 26 * S, 116 * S], fill=swatch)
        dr.text((kx + 34 * S, 106 * S), lab, font=f_key, fill=MUTED)
        kx += 34 * S + dr.textlength(lab, font=f_key) + 22 * S
    tag = "Snapshot \u00b7 " + date_s
    tw = dr.textlength(tag, font=f_key)
    dr.text((W - MX - tw, 106 * S), tag, font=f_key, fill=MUTED)

    # ---- the chart: the page's price pane, its own geometry ----
    x0, x1 = 46 * S, 1086 * S
    y0, y1 = 140 * S, 556 * S
    plotW, plotH = x1 - x0, y1 - y0
    n = end - start + 1

    def X(i):
        return x0 + (plotW / 2 if n <= 1
                     else (i - start) / (n - 1) * plotW)

    def Y(p):
        return y0 + (hi - p) / (hi - lo) * plotH

    def grid(d, a):
        for g in range(4):
            gy = Y(lo + (hi - lo) * g / 3)
            d.line([(x0, gy), (x1, gy)], fill=(148, 163, 184, a),
                   width=S)
    dr = blend(grid, 46)
    f_ax = font(13)
    for g in range(4):
        gv = lo + (hi - lo) * g / 3
        dr.text((1096 * S, Y(gv) - 7 * S), _fin_fmt_axis(gv),
                font=f_ax, fill=MUTED)
    # date labels: five evenly spaced bars, the page's own picks
    for k in range(5):
        xi = start + int((n - 1) * k / 4 + 0.5)
        yy, mm, _dd = bars[xi][0].split("-")
        lab = "%s \u2019%s" % (_FIN_MONTHS[int(mm) - 1], yy[2:])
        lw = dr.textlength(lab, font=f_ax)
        lx = min(max(X(xi) - lw / 2, 24 * S), W - 24 * S - lw)
        dr.text((lx, 566 * S), lab, font=f_ax, fill=MUTED)

    def line(vals, color, width):
        seg = []
        for i in range(start, end + 1):
            if vals[i] is None:
                if len(seg) > 1:
                    dr.line(seg, fill=color, width=width, joint="curve")
                seg = []
            else:
                seg.append((X(i), Y(vals[i])))
        if len(seg) > 1:
            dr.line(seg, fill=color, width=width, joint="curve")

    line(closes, TEXT, 4)        # the page's 1.8px close line
    line(ma50, MA50C, 2 * S)     # the page's 2px 50-week average
    line(ma200, MA200C, 3 * S)   # the page's 3px 200-week average
    # the latest point, dotted like the Bitcoin snapshot's today dot
    ex, ey = X(end), Y(last_close)
    R = 5 * S
    dr.ellipse([ex - R, ey - R, ex + R, ey + R], fill=TEXT,
               outline=(255, 255, 255), width=S)

    dr.rectangle([0, 0, W - 1, H - 1], outline=(35, 40, 51), width=S)
    img = img.resize((1200, 630), Image.LANCZOS)
    img.save(out_path, "JPEG", quality=90)
    return {
        "key": key, "name": name, "title": title,
        "close": last_close, "close_s": close_s, "date": date_s,
        "window_bars": n, "first_bar": bars[start][0],
        "last_bar": last_date,
        "ma50": any(v is not None for v in ma50[start:end + 1]),
        "ma200": any(v is not None for v in ma200[start:end + 1]),
    }


# Johnny's stocks — the membership list, exactly 22 (Johnny's
# ruling, 2026-12-06). Mirrors scoreboard-stocks.json; membership
# changes only on Johnny's explicit word. Surfaces that present
# names AS Johnny's stocks (share snapshots here, the page's
# Johnny's-stocks group) read membership from this positive
# list, never from the absence of chart-only flags.
JOHNNYS_KEYS = {"GOOGL", "ASST", "CIFR", "SPCX", "NBIS", "IREN",
                "AAOI", "NVDA", "AMD", "PLTR", "MU", "TSLA", "MSTR",
                "TSM", "LLY", "WM", "COST", "JPM", "WMT",
                "CNSWF", "CRWV", "BRK.B"}


def render_finance_snapshots(chart_output, out_dir):
    """Render og-finance.jpg (the S&P 500, the page's own opening
    view) and one og-finance-<TICKER>.jpg per stock of Johnny's 22,
    from the weekly output dict. Each render is isolated: a failure
    leaves that image's previous copy standing and is logged, never
    raised — the data files are already written."""
    series = chart_output.get("series") or {}
    jobs = []
    if series.get("SPX", {}).get("bars"):
        jobs.append(("SPX", os.path.join(out_dir, "og-finance.jpg")))
    for key in sorted(series):
        if key not in JOHNNYS_KEYS:
            continue
        entry = series[key]
        if entry.get("bars"):
            jobs.append((key, os.path.join(
                out_dir, "og-finance-%s.jpg" % key)))
    done = []
    for key, out_path in jobs:
        try:
            st = render_finance_snapshot(key, series[key], out_path)
            done.append(st)
            log("  snapshot %s: %s, close %s, week ending %s"
                % (os.path.basename(out_path), st["title"],
                   st["close_s"], st["date"]))
        except Exception as exc:
            log("  WARNING: snapshot for %s failed (%s) — previous "
                "image stands." % (key, exc))
    log("Share snapshots: %d of %d rendered." % (len(done), len(jobs)))
    return done


def build_first_file(d_output, out_dir, log=print):
    """Write finance-chart-first.json — the Finance page's
    first-paint file, built from this run's daily output (see the
    load-speed spec, 2026-11-23). Same top-level shape as the daily
    file, holding only what the first screen paints from:

    - series.SPX: the full SPX entry with its bars (and the P/E
      array, sliced at the same bar) trimmed to FIRST_FILE_CUTOFF;
      the buy / sell / score_buys signal arrays ride in full —
      signal dates are few and are never trimmed;
    - latest: for every series, its name and its most recent 24 buy
      and 24 sell dates — everything the Latest-dots panel reads;
    - the daily file's own last_updated / through, so the page can
      key its cache on the same data day.

    Isolated like the market-context and intraday writers: the
    caller catches any failure and the previous file stands."""
    d_series = d_output["series"]
    spx = d_series.get("SPX")
    if not spx or not spx.get("bars"):
        raise ValueError("daily output carries no SPX bars")
    entry = dict(spx)
    bars = spx["bars"]
    cut = 0
    while cut < len(bars) and bars[cut][0] < FIRST_FILE_CUTOFF:
        cut += 1
    entry["bars"] = bars[cut:]
    pe = spx.get("pe")
    if pe is not None and len(pe) == len(bars):
        entry["pe"] = pe[cut:]
    latest = {}
    for key, s in d_series.items():
        if not s:
            continue
        latest[key] = {
            "name": s.get("name"),
            "buy": (s.get("buy") or [])[-24:],
            "sell": (s.get("sell") or [])[-24:],
        }
    output = {
        "last_updated": d_output["last_updated"],
        "source": "The Finance page's first-paint file: SPX daily "
                  "bars since %s plus every series' latest buy / "
                  "sell signal dates, split from the same run's "
                  "finance-chart-daily.json — see that file for the "
                  "full data and its source note."
                  % FIRST_FILE_CUTOFF,
        "through": d_output["through"],
        "series": {"SPX": entry},
        "latest": latest,
        "nasdaq100": d_output.get("nasdaq100"),
        "congress": d_output.get("congress"),
    }
    out_path = os.path.join(out_dir, FIRST_OUT_FILE)
    tmp_path = out_path + ".tmp"
    with open(tmp_path, "w") as fh:
        json.dump(output, fh, separators=(",", ":"))
    os.replace(tmp_path, out_path)
    log("Wrote %s (SPX %d bars since %s, latest dots for %d series, "
        "through %s)."
        % (out_path, len(entry["bars"]), FIRST_FILE_CUTOFF,
           len(latest), output["through"]))


def guard_no_shrink(kind, new_series, prev_series, through, anchor,
                    allowance_days):
    """Completeness guard (2026-11-23, the Bitcoin rule): a run
    whose output would shrink the published record or end it
    early must fail, never publish. Returns a list of problems
    (empty = the output may ship):
      - every series the previous file carries must still be
        present, with at least as many bars, ending no earlier;
      - the file's through must sit within allowance_days of the
        anchor (the last completed period this run set out to
        reach) — the allowance covers market holidays, which
        last_completed_day / last_completed_friday do not model.
    A deliberate universe removal trips the first rule on
    purpose: the run fails loudly until a human refreshes the
    previous file, rather than a series vanishing in silence."""
    problems = []
    for key in sorted(prev_series):
        prev_bars = (prev_series.get(key) or {}).get("bars") or []
        if not prev_bars:
            continue
        new_bars = (new_series.get(key) or {}).get("bars") or []
        if not new_bars:
            problems.append("%s: %s series vanished" % (kind, key))
        elif len(new_bars) < len(prev_bars):
            problems.append("%s: %s shrank %d -> %d bars"
                            % (kind, key, len(prev_bars),
                               len(new_bars)))
        elif new_bars[-1][0] < prev_bars[-1][0]:
            problems.append("%s: %s ends %s, before the previous %s"
                            % (kind, key, new_bars[-1][0],
                               prev_bars[-1][0]))
    if not through:
        problems.append("%s: no series carries bars" % kind)
    elif (anchor - date.fromisoformat(through)).days > allowance_days:
        problems.append("%s: through %s is %d days before the last "
                        "completed period %s"
                        % (kind, through,
                           (anchor - date.fromisoformat(through)).days,
                           anchor))
    return problems


# --- Finalization discipline (2026-11-25) ---------------------------
# A bar is PROVISIONAL until its market's day has closed and
# settled; the feed's first serving of a bar is not its final word.
# The 2026-11-24 build (completed 22:30 UTC) froze two pre-final
# bars as final: BTC's Nov 24 bar, captured two hours before its
# UTC day ended (close $59,815.43 vs the finalized $59,747.77),
# and GC=F's, captured before Yahoo finalized it (close $3,552.90
# vs $3,561.90, volume ~46k contracts short) — on final data
# GOLD's Nov 24 buy dot never prints (RSI 30.03 > 30). US
# equities and the VIX, whose markets had closed and settled
# before the fetch, matched the official record to the digit.
# The discipline: every run re-fetches the full history (the
# builder's standing architecture), the revision check below
# compares the fresh bars against the previous file's and logs
# every change, and the indicator dots are recomputed from the
# latest bars on every run — so a revised bar revises its dot.
# Provisional bars are published (the file's contract is the
# last completed US session) but are NAMED in the log as
# provisional, and the next run's revision lines show exactly
# how they settled. A run whose previous file cannot be read
# cannot run the check and fails loudly (see main()).
def final_through_for(symbol, today, now_utc):
    """The last day whose bar is FINAL for this market right now.
    US equities/indexes/FX keep the standing rule (a day counts
    once it is past, or from 21:00 UTC — after the 16:00 ET close
    and its settlement window). Futures (=F) finalize after the
    17:00 ET Globex close plus Yahoo's own finalization lag:
    final from 23:00 UTC. BTC trades UTC days: a day is final
    one hour after it ends (01:00 UTC the next day)."""
    if symbol == "BTC-USD":
        return (now_utc - timedelta(hours=1)).date() \
            - timedelta(days=1)
    if symbol.endswith("=F"):
        return today if now_utc.hour >= 23 \
            else today - timedelta(days=1)
    return last_completed_day(today, now_utc)


def revision_report(kind, new_series, prev_series, through_iso,
                    window_days=14):
    """Log every bar the feed has revised since the previous file.

    Compares the freshly built bars against the previous file's
    date by date. A changed bar inside the recent window is
    logged individually (old close -> new close, old volume ->
    new volume); older changes (a split restatement rewrites
    history wholesale, legitimately) are counted, not itemized.
    Revisions are normal — a provisional bar settling — but they
    are never silent. Returns the lines to log."""
    lines = []
    if not prev_series:
        lines.append("REVISIONS %s: no previous file — nothing "
                     "to compare" % kind)
        return lines
    window_start = (date.fromisoformat(through_iso)
                    - timedelta(days=window_days)).isoformat()
    n_recent = 0
    n_older = 0
    touched = set()
    for key in sorted(new_series):
        prev_bars = {b[0]: b for b in
                     (prev_series.get(key) or {}).get("bars") or []}
        if not prev_bars:
            continue
        for b in (new_series.get(key) or {}).get("bars") or []:
            old = prev_bars.get(b[0])
            if old is None:
                continue
            if [float(x) for x in old[1:5]] != [float(x) for x in b[1:5]] \
                    or int(old[5]) != int(b[5]):
                touched.add(key)
                if b[0] >= window_start:
                    n_recent += 1
                    lines.append(
                        "REVISED %s %s %s: close %s -> %s, "
                        "volume %s -> %s"
                        % (kind, key, b[0], old[4], b[4],
                           old[5], b[5]))
                else:
                    n_older += 1
    if n_recent or n_older:
        lines.append("REVISIONS %s: %d recent bar(s) revised, "
                     "%d older bar(s) changed, across %d series"
                     % (kind, n_recent, n_older, len(touched)))
    else:
        lines.append("REVISIONS %s: none — every overlapping bar "
                     "matches the previous file" % kind)
    return lines


# How far back the daily date-completeness guard looks. The count
# guard alone cannot see a hole: tonight's SNDK fetch ties the
# published count once the newest day's bar lands, holes and all.
# The recent window is checked day by day; deeper history is
# protected by the no-vanished-date rule below (a date that was
# ever published may never disappear) — and by the 2026-11-25
# full-history scan archived with this change, which found the
# only deep holes are legacy futures/FX archive gaps in the band
# series (pit-era exchange holidays and two Yahoo-wide gap days),
# for which no free exchange-official fill exists.
DATE_GUARD_WINDOW_DAYS = 45


def guard_dates_daily(new_series, prev_series, through_day,
                      tagged=None):
    """Date-completeness guard for the daily file (2026-11-25).

    When `tagged` (a list) is supplied, every problem is also
    appended there as (key, kind, message, details) — kind is
    "vanished", "missing" or "euro_week", details the offending
    dates (or week descriptors for EURO) — so the publish
    decision can attribute each problem to its series and split
    declared holds from refusals (classify_daily_problems). The
    returned problem strings are unchanged either way.

    Two rules, alongside (never instead of) the count guard:
      1. No vanished date: every date the previous file published
         for a series must still be present. A feed that restates
         history by dropping a real trading day (SNDK 2026-11-24)
         fails here even when its bar count ties.
      2. Recent completeness: inside the last DATE_GUARD_WINDOW_DAYS
         days up to through_day, every expected trading day inside
         a series' own span must carry a bar. Expected days are
         the market's own consensus — a day at least half of this
         run's span-eligible US series traded — unioned with the
         previous file's SPX dates, so a feed-wide null day cannot
         vote itself out of the calendar. BTC trades every
         calendar day and is judged against the calendar itself.
         Yahoo timestamps
         EURUSD=X bars in UTC against a 17:00-ET FX day, so its
         dates wobble by a day around DST changes (the 2026-11-25
         scan found 676 Friday "holes" against 697 Sunday bars —
         the data is complete, the dating is not day-exact), so
         EURO is judged by the week instead: each recent Mon–Fri
         week must carry at least four of its bars. Rule 1 above
         still binds EURO at full strength.
    """
    problems = []
    through_iso = through_day.isoformat()
    window_start = (through_day
                    - timedelta(days=DATE_GUARD_WINDOW_DAYS)).isoformat()

    def date_set(entry):
        return {b[0] for b in (entry or {}).get("bars") or []}

    new_sets = {k: date_set(v) for k, v in new_series.items()}

    # Rule 1: no previously published date may vanish.
    for key in sorted(prev_series):
        prev_dates = date_set(prev_series.get(key))
        if not prev_dates:
            continue
        vanished = sorted(prev_dates - new_sets.get(key, set()))
        if vanished:
            msg = ("daily: %s lost %d previously published date(s): %s"
                   % (key, len(vanished),
                      ", ".join(vanished[:6])
                      + ("..." if len(vanished) > 6 else "")))
            problems.append(msg)
            if tagged is not None:
                tagged.append((key, "vanished", msg, vanished))

    # Expected market days for the recent window.
    us_keys = [k for k in new_series if k != "BTC"]
    span = {}
    for k in us_keys:
        ds = new_sets.get(k) or set()
        if ds:
            span[k] = (min(ds), max(ds))
    expected = set()
    day = date.fromisoformat(window_start)
    while day <= through_day:
        iso = day.isoformat()
        if day.weekday() < 5:  # US markets never session on a weekend
            eligible = [k for k in us_keys
                        if k in span and span[k][0] <= iso <= through_iso]
            if eligible:
                have = sum(1 for k in eligible
                           if iso in new_sets.get(k, set()))
                if have >= 0.5 * len(eligible):
                    expected.add(iso)
        day += timedelta(days=1)
    prev_spx = date_set(prev_series.get("SPX"))
    expected |= {d for d in prev_spx if window_start <= d <= through_iso}

    # Rule 2: recent completeness per series.
    for key in sorted(new_series):
        ds = new_sets.get(key) or set()
        if not ds:
            continue
        first = min(ds)
        if key == "BTC":
            want = set()
            day = max(date.fromisoformat(window_start),
                      date.fromisoformat(first))
            while day <= through_day:
                want.add(day.isoformat())
                day += timedelta(days=1)
            missing = sorted(want - ds)
        elif key == "EURO":
            # Week-granularity check (see the docstring): each of
            # the last six Mon–Fri weeks inside the window must
            # carry at least four bars dated from its Monday up
            # to the next Monday (a Sunday-dated bar belongs to
            # the week it opens).
            missing = []
            monday = through_day - timedelta(days=through_day.weekday())
            for w in range(6):
                wk_start = monday - timedelta(days=7 * w)
                wk_end = wk_start + timedelta(days=7)
                if wk_end <= date.fromisoformat(window_start):
                    break
                if wk_start.isoformat() < first:
                    break
                n = sum(1 for d in ds
                        if wk_start.isoformat() <= d < wk_end.isoformat())
                if w == 0:
                    # The through day's own week is still forming:
                    # demand only the weekdays already elapsed,
                    # less one for the Sunday-dating wobble.
                    elapsed = sum(
                        1 for i in range(7)
                        if wk_start + timedelta(days=i) <= through_day
                        and (wk_start + timedelta(days=i)).weekday() < 5)
                    need = max(0, elapsed - 1)
                else:
                    need = 4
                if n < need:
                    missing.append("%s week (%d bars, needs %d)"
                                   % (wk_start.isoformat(), n, need))
            if missing:
                msg = ("daily: EURO carries too few bars in recent "
                       "week(s): %s" % ", ".join(missing))
                problems.append(msg)
                if tagged is not None:
                    tagged.append(("EURO", "euro_week", msg, missing))
            continue
        else:
            missing = sorted(d for d in expected
                             if first <= d and d not in ds)
        if missing:
            msg = ("daily: %s is missing trading day(s) %s inside "
                   "the last %d days"
                   % (key, ", ".join(missing[:6])
                      + ("..." if len(missing) > 6 else ""),
                      DATE_GUARD_WINDOW_DAYS))
            problems.append(msg)
            if tagged is not None:
                tagged.append((key, "missing", msg, missing))
    return problems


def classify_daily_problems(shrink_problems, date_problems, tagged,
                            new_series, prev_series, prev_held,
                            today_iso):
    """Split the daily guards' problems into declared holds and
    refusals (2026-11-29, freshness Phase 3 — see the module
    docstring's "Declared holds" paragraph).

    A problem becomes a HOLD only when every one of these holds:
      - it is a date-completeness problem (kind "missing", or
        EURO's week form) attributed to exactly one series;
      - that series is not a headline key (HEADLINE_KEYS may
        never be held);
      - the series carries NO shrink-guard problem (vanished,
        shrunken, ends-earlier are structural, always refusals);
      - the series' new bars are identical to the previous
        file's, date for date and value for value — the source
        returned nothing new, so what publishes is the last
        verified state, never changed-but-incomplete data;
      - every missing day falls AFTER the previous series' last
        bar (a shortfall inside the published span is a hole,
        not a lag) — for EURO, every short week starts no
        earlier than the Monday of the previous last bar's week.
    Everything else — file-level problems, vanished dates, any
    problem on a changed series, anything on a headline series —
    stays a refusal, word for word as the guards produced it.

    Returns (holds, refusals): holds maps key ->
    {"through", "reason", "first_held"} (first_held carried from
    the previous file's held map when the series was already
    held, else today); refusals is the list of problem strings
    that must still kill the run."""
    keys = set(new_series) | set(prev_series)

    def shrink_key(msg):
        for k in keys:
            if msg.startswith("daily: %s " % k):
                return k
        return None

    refusals = []
    shrink_by_key = {}
    for msg in shrink_problems:
        k = shrink_key(msg)
        if k is None:
            refusals.append(msg)  # file-level: always a refusal
        else:
            shrink_by_key.setdefault(k, []).append(msg)

    tagged_by_key = {}
    tagged_msgs = set()
    for key, kind, msg, details in tagged:
        tagged_by_key.setdefault(key, []).append((kind, msg, details))
        tagged_msgs.add(msg)
    for msg in date_problems:
        if msg not in tagged_msgs:
            # A date problem the tagger did not attribute must
            # never slip through as anything but a refusal.
            refusals.append(msg)

    holds = {}
    for key in sorted(tagged_by_key):
        entries = tagged_by_key[key]
        msgs = [m for _kind, m, _d in entries]
        prev_bars = (prev_series.get(key) or {}).get("bars") or []
        new_bars = (new_series.get(key) or {}).get("bars") or []
        holdable = (
            key not in HEADLINE_KEYS
            and key not in shrink_by_key
            and bool(prev_bars)
            and new_bars == prev_bars)
        if holdable:
            prev_last = prev_bars[-1][0]
            monday = date.fromisoformat(prev_last)
            monday -= timedelta(days=monday.weekday())
            for kind, _msg, details in entries:
                if kind == "missing":
                    if any(d <= prev_last for d in details):
                        holdable = False
                elif kind == "euro_week":
                    if any(w.split(" ")[0] < monday.isoformat()
                           for w in details):
                        holdable = False
                else:  # "vanished" or anything unforeseen
                    holdable = False
        if not holdable:
            refusals.extend(msgs)
            continue
        first_held = (prev_held.get(key) or {}).get("first_held") \
            or today_iso
        reason = "; ".join(
            m[len("daily: "):] if m.startswith("daily: ") else m
            for m in msgs)
        holds[key] = {"through": prev_bars[-1][0],
                      "reason": reason,
                      "first_held": first_held}
    for k in sorted(shrink_by_key):
        refusals.extend(shrink_by_key[k])
    return holds, list(dict.fromkeys(refusals))


def guard_dates_weekly(new_series, prev_series):
    """Date-completeness guard for the weekly file (2026-11-25):
    no previously published Friday may vanish (full history), and
    no weekly series may skip a week among its recent bars —
    weekly bars are dated by Friday, so consecutive bars sit
    exactly 7 days apart and a 14-day step is a dropped week.
    The grid check covers only the last ten bars: the deep
    archive carries three legacy Yahoo gaps (BRENT 2009, CORN
    2000, EURO 2008, all found by the 2026-11-25 scan) that no
    free exchange-official source can fill, and a full-history
    grid check would fail every run over them forever — the
    no-vanished rule still keeps them from ever growing."""
    problems = []
    for key in sorted(new_series):
        bars = (new_series.get(key) or {}).get("bars") or []
        if not bars:
            continue
        dates = [b[0] for b in bars]
        prev_dates = {b[0] for b in
                      (prev_series.get(key) or {}).get("bars") or []}
        vanished = sorted(prev_dates - set(dates))
        if vanished:
            problems.append(
                "weekly: %s lost %d previously published date(s): %s"
                % (key, len(vanished),
                   ", ".join(vanished[:6])
                   + ("..." if len(vanished) > 6 else "")))
        recent = dates[-11:]
        for a, b in zip(recent, recent[1:]):
            gap = (date.fromisoformat(b) - date.fromisoformat(a)).days
            if gap != 7:
                problems.append(
                    "weekly: %s jumps %s -> %s (%d days) — a week "
                    "is missing or misdated" % (key, a, b, gap))
                break
    return problems


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else OUT_FILE
    now_utc = datetime.now(timezone.utc)
    today = now_utc.date()
    through = last_completed_friday(today, now_utc)
    period1 = int(datetime(START.year, START.month, START.day,
                           tzinfo=timezone.utc).timestamp())
    period2 = int(now_utc.timestamp()) + 86400

    previous = {}
    if os.path.exists(out_path):
        try:
            with open(out_path) as fh:
                previous = (json.load(fh) or {}).get("series") or {}
        except Exception as exc:
            # The guards and the revision check both read the
            # previous file; without it neither can run, and an
            # unverifiable night must fail loudly, never proceed
            # unguarded (finalization discipline, 2026-11-25).
            log("ERROR: could not read previous %s (%s) — the "
                "guards and revision check cannot run, so this "
                "run fails and the previous file stands."
                % (out_path, exc))
            return 1

    # Member-submitted tickers: derive the submission part of the
    # universe from the approved feed + the previous file (see
    # submission_instruments). Extending the module list here,
    # before every build loop reads it, is the whole integration —
    # no list in this file names a submitted ticker.
    for key, symbol, name in submission_instruments(previous):
        ALL_INSTRUMENTS.append((key, symbol, name))
        SUB_ONLY_KEYS.add(key)
        log("submission instrument derived: %s (%s) — %s"
            % (key, symbol, name))

    # P/E preparation: one CIK map for the whole run, companyfacts
    # cached per CIK (GOOG and GOOGL share one). Any EDGAR failure is
    # logged and simply leaves series without fresh pe — prices are
    # never held hostage to it.
    cik_map = {}
    try:
        cik_map = load_cik_map()
        log("EDGAR ticker map loaded (%d tickers)." % len(cik_map))
    except Exception as exc:
        log("EDGAR ticker map FAILED (%s) — no fresh P/E this run." % exc)
    facts_cache = {}
    full_facts_cache = {}
    splits_cache = {}

    def pe_for(key, symbol, bars):
        if key in BENCHMARK_KEYS or symbol in PE_EXCLUDE:
            return None
        cik = cik_map.get(symbol)
        if not cik:
            return None
        if cik not in facts_cache:
            facts = fetch_edgar_json(EDGAR_FACTS_URL % cik)
            full_facts_cache[cik] = facts
            units = (facts.get("facts", {}).get("us-gaap", {})
                     .get("EarningsPerShareDiluted", {}).get("units", {}))
            facts_cache[cik] = units.get("USD/shares")
            time.sleep(0.15)  # SEC fair access: stay well under 10/s
        eps_facts = facts_cache[cik]
        if not eps_facts:
            return None
        # Split history, one keyless Yahoo call per symbol. Without
        # it the EPS history cannot be put on the prices' basis, so
        # a failure ships no fresh P/E (the previous file's carries
        # over) rather than an unadjusted one.
        if symbol not in splits_cache:
            splits_cache[symbol] = fetch_splits(symbol)
            time.sleep(0.15)
        pe = compute_pe(bars, eps_facts, splits_cache[symbol])
        if pe is None or not any(v is not None for v in pe):
            return None
        return pe

    series = {}
    missing = []
    kept_old = []
    for key, symbol, name in ALL_INSTRUMENTS:
        log("=== %s (%s) ===" % (key, symbol))
        try:
            bars = fetch_yahoo(symbol, period1, period2)
            bars = [b for b in bars if b[0] <= through.isoformat()]
            if not bars:
                raise ValueError("no completed weekly bars returned")
        except Exception as exc:
            log("  FAILED: %s" % exc)
            if key in previous and previous[key].get("bars"):
                series[key] = previous[key]
                kept_old.append(key)
                log("  keeping previous series (%d bars, through %s)"
                    % (len(previous[key]["bars"]), previous[key]["bars"][-1][0]))
            elif key in BAND_KEYS:
                # A band instrument (pass 2) must never fail the
                # whole run — least of all on its first run, when no
                # previous series exists yet. The page treats the
                # missing series as an honest empty state; the cell
                # still selects, the chart says no data yet.
                log("  band instrument %s has no data this run — "
                    "skipping it (the run continues)" % key)
            elif key in SUB_ONLY_KEYS:
                # Same first-run rule as the band: a submitted
                # ticker with no data yet skips, never fails —
                # one member's ticker must not hold the whole
                # night's publish hostage. It retries every run
                # and its add_state stays queued, which is the
                # truth.
                log("  submitted ticker %s has no data this run "
                    "— skipping it (the run continues)" % key)
            else:
                missing.append(key)
            time.sleep(1)
            continue
        log("  %d weekly bars, %s .. %s, last close %.2f"
            % (len(bars), bars[0][0], bars[-1][0], bars[-1][4]))
        entry = {"name": name, "symbol": symbol, "bars": bars}
        if key in NDX_ONLY_KEYS:
            # Chart-only flag: the page's first dropdown, scoreboard,
            # runner and backtest never see these; the second
            # (Nasdaq-100) dropdown works from "nasdaq100" below.
            entry["ndx"] = True
        if key in CONGRESS_ONLY_KEYS:
            # Congress-traded flag (Wave A): the same chart-only
            # treatment as "ndx", under its own name — the page's
            # Politicians' stocks group works from the series
            # themselves, and "congress" below lists the wave.
            entry["cgx"] = True
        if key in BAND_KEYS:
            # The band's own instruments (pass 2): the page's stock
            # dropdown skips "band" entries exactly like "ndx" ones;
            # the strip itself selects them.
            entry["band"] = True
        if key in SUB_ONLY_KEYS:
            # Member-submitted flag (2026-12-10): bookkeeping
            # only — it lets the next run's derivation keep the
            # series if the feed is unreachable. The page reads
            # the series as a plain covered stock.
            entry["sub"] = True
        # P/E: fresh from EDGAR where computable; on any failure, the
        # previous pe carries over only when the old bars are a strict
        # date-prefix of the new ones (appended weeks get null — their
        # P/E is unknown this run, never a stale repeat).
        try:
            pe = pe_for(key, symbol, bars)
        except Exception as exc:
            log("  P/E FAILED for %s: %s" % (key, exc))
            pe = None
        if pe is None and key in previous:
            prev = previous[key]
            prev_bars = prev.get("bars") or []
            prev_pe = prev.get("pe")
            if prev_pe and len(prev_pe) == len(prev_bars) and \
                    [b[0] for b in prev_bars] == \
                    [b[0] for b in bars[:len(prev_bars)]]:
                pe = list(prev_pe) + [None] * (len(bars) - len(prev_pe))
                log("  P/E carried over from the previous file for %s" % key)
        if pe is not None:
            entry["pe"] = pe
            log("  P/E: %d of %d weeks computable"
                % (sum(1 for v in pe if v is not None), len(pe)))
        elif key not in BENCHMARK_KEYS and symbol not in PE_EXCLUDE:
            log("  P/E: none computable for %s" % key)
        series[key] = entry
        time.sleep(1)  # be polite to the endpoint

    if missing:
        # An instrument with neither fresh nor previous data must never
        # silently vanish from the chart: fail the run, keep the old file.
        log("NO DATA for %s — leaving the previous %s untouched."
            % (", ".join(missing), out_path))
        return 1

    # ---- Primary-source weekly pass (2026-12-01) ----
    # A weekly series Yahoo truncates (SNDK's post-split weeks)
    # skips no week internally, so the date guard below cannot
    # see it: the series simply stops early and the file would
    # publish around it. Before the guards run, any series
    # ending before the run's completed Friday gets the
    # primary-source tier (primary_weekly_fill): the issuer's
    # own source may fill the missing completed weeks under
    # the same two-source admission as every other fill, and a
    # browser-only source escalates by name in this log the
    # same day. Series kept whole from the previous file are
    # left verbatim, exactly as in the daily failover pass —
    # filling them would mix two runs' data.
    for key, symbol, name in ALL_INSTRUMENTS:
        if key in kept_old:
            continue
        entry = series.get(key)
        if not entry or not entry.get("bars"):
            continue
        new_bars, w_filled = primary_weekly_fill(
            key, symbol, entry["bars"], through.isoformat())
        if w_filled:
            entry["bars"] = new_bars
            # P/E realign, mirroring the daily failover pass:
            # recompute from the refilled bars; carry the
            # previous array only when it aligns with the
            # refilled prefix, else drop it.
            try:
                pe = pe_for(key, symbol, new_bars)
            except Exception as exc:
                log("  P/E FAILED for %s after primary weekly "
                    "fill (%s)" % (key, exc))
                pe = None
            if pe is None and key in previous:
                prev = previous[key]
                prev_bars = prev.get("bars") or []
                prev_pe = prev.get("pe")
                if prev_pe and len(prev_pe) == len(prev_bars) \
                        and [b[0] for b in prev_bars] == \
                        [b[0] for b in new_bars[:len(prev_bars)]]:
                    pe = list(prev_pe) + [None] * (
                        len(new_bars) - len(prev_pe))
                    log("  P/E carried over from the previous "
                        "file for %s" % key)
            if pe is not None:
                entry["pe"] = pe
            elif "pe" in entry:
                del entry["pe"]
            log("  PRIMARY: %s weekly filled %d week(s) (%s)"
                % (key, len(w_filled), ", ".join(w_filled)))

    last_dates = [s["bars"][-1][0] for s in series.values() if s.get("bars")]
    output = {
        "last_updated": today.isoformat(),
        "source": "Yahoo Finance v8 chart API (query1.finance.yahoo.com), "
                  "weekly OHLCV bars dated by each week's Friday; "
                  "completed weeks only. P/E arrays: weekly close / "
                  "trailing-twelve-month diluted EPS from SEC EDGAR "
                  "companyfacts, point-in-time by first filing date, "
                  "each period taken from its original filing and "
                  "split-adjusted to the prices' basis",
        "through": max(last_dates) if last_dates else None,
        "series": series,
        "nasdaq100": [ticker for ticker, _name in NASDAQ100],
        "congress": [key for key, _symbol, _name
                     in CONGRESS_INSTRUMENTS],
    }
    for line in revision_report("weekly", series, previous,
                                output["through"] or through.isoformat()):
        log(line)
    problems = guard_no_shrink("weekly", series, previous,
                               output["through"], through, 9)
    problems += guard_dates_weekly(series, previous)
    if problems:
        for p in problems:
            log("GUARD: %s" % p)
        log("Refusing to publish a shrunken or stale %s — the "
            "previous file stands." % out_path)
        return 1
    tmp_path = out_path + ".tmp"
    with open(tmp_path, "w") as fh:
        json.dump(output, fh, separators=(",", ":"))
    os.replace(tmp_path, out_path)
    log("Wrote %s (%d instruments, through %s%s)."
        % (out_path, len(series), output["through"],
           ", kept previous for: " + ", ".join(kept_old) if kept_old else ""))

    # ---- share snapshots: og-finance.jpg + one
    # og-finance-<TICKER>.jpg per stock, drawn from the weekly
    # output just written (the share-snapshots section above).
    # Isolated like the daily file below: a render failure
    # leaves the previous images standing and never touches
    # the data files.
    try:
        render_finance_snapshots(
            output, os.path.dirname(os.path.abspath(out_path)))
    except Exception as exc:
        log("WARNING: share snapshots failed (%s) — previous "
            "og-finance images stand." % exc)

    # ---- the daily file: same instruments, daily bars, full history ----
    # Written second, from the same EDGAR facts cache, so a daily
    # failure can never degrade the weekly file above. The workflow's
    # commit step picks this file up once its name joins the git add
    # line; until then the committed copy is the one this script's
    # runs ship by hand.
    daily_path = os.path.join(os.path.dirname(os.path.abspath(out_path)),
                              DAILY_OUT_FILE)
    through_day = last_completed_day(today, now_utc)
    # The session cap for every session-bound series (all but
    # BTC): on a holiday run the calendar day leads the last
    # completed session, and a bar dated past that session must
    # not enter a series (see last_completed_session_day — the
    # 2026-12-25 EURO future bar). On a session day the two are
    # the same day and the cap changes nothing.
    session_day = last_completed_session_day(today, now_utc)
    # Full history: the same START as the weekly fetch (2000-01-01).
    # Until 2026-11-20 this was years_ago(today, 5), which capped the
    # chart's Daily view at the 5Y range.
    cutoff = START
    d_period1 = period1 - 10 * 86400
    d_previous = {}
    d_prev_held = {}
    if os.path.exists(daily_path):
        try:
            with open(daily_path) as fh:
                d_prev_doc = json.load(fh) or {}
                d_previous = d_prev_doc.get("series") or {}
                d_prev_held = d_prev_doc.get("held") or {}
        except Exception as exc:
            # Same rule as the weekly read above: no previous
            # file, no guards, no revision check — fail loudly.
            log("ERROR: could not read previous %s (%s) — the "
                "guards and revision check cannot run, so this "
                "run fails and the previous daily file stands "
                "(the weekly %s above is unaffected)."
                % (daily_path, exc, out_path))
            return 1
    d_series = {}
    d_missing = []
    d_kept_old = []
    for key, symbol, name in ALL_INSTRUMENTS:
        log("=== %s (%s) daily ===" % (key, symbol))
        # This series' ingestion cap: BTC trades every calendar
        # day and keeps the calendar day; every session-bound
        # series is capped at the last completed session, so a
        # bar dated after it — an FX bar served on a US holiday
        # above all — never enters the series, by the direct
        # fetch or by any fill below (they all bound to cap_iso).
        cap_iso = (through_day if key == "BTC"
                   else session_day).isoformat()
        try:
            bars, holes = fetch_yahoo_daily_holed(symbol, d_period1,
                                                  period2)
            if key != "BTC":
                future = [b[0] for b in bars if b[0] > cap_iso]
                if future:
                    log("  SESSION CAP %s: %d bar(s) dated after "
                        "the last completed session %s dropped "
                        "at ingestion (%s) — a session-bound "
                        "series never carries a future bar"
                        % (key, len(future), cap_iso,
                           ", ".join(future)))
            bars = [b for b in bars
                    if cutoff.isoformat() <= b[0] <= cap_iso]
            if not bars:
                raise ValueError("no completed daily bars returned")
            if bars[-1][0] < cap_iso:
                # Short-tail recovery (2026-12-11): the long-range
                # response can END before the last completed
                # session without nulling it — no timestamp for
                # the day, so no hole, nothing for the fill to
                # admit or the guard to see but a shrunken series
                # (the VIX lost 2026-12-10 this way on two runs
                # while CBOE already carried the day and FRED
                # VIXCLS had not yet published it, so no fill
                # could have admitted it either). Ask Yahoo again
                # over a short window — the witness tier's
                # standing remedy for long-range drops (SNDK,
                # 2026-12-01) — and merge the tail it serves; a
                # day it still lacks stands for the fill and the
                # guard exactly as before.
                _p1 = int(datetime.combine(
                    date.fromisoformat(bars[-1][0])
                    - timedelta(days=20),
                    datetime.min.time(),
                    tzinfo=timezone.utc).timestamp())
                _p2 = int(datetime.combine(
                    date.fromisoformat(cap_iso) + timedelta(days=2),
                    datetime.min.time(),
                    tzinfo=timezone.utc).timestamp())
                try:
                    _tb, _th = fetch_yahoo_daily_holed(symbol,
                                                       _p1, _p2)
                except Exception:
                    _tb, _th = [], set()
                _have = {b[0] for b in bars}
                _added = [b for b in _tb
                          if b[0] not in _have
                          and cutoff.isoformat() <= b[0]
                          <= cap_iso]
                if _added:
                    bars = sorted(bars + _added,
                                  key=lambda b: b[0])
                    log("  TAIL RECOVERED %s: the long-range "
                        "response ended at %s; the short window "
                        "served %d more bar(s) through %s"
                        % (key, max(_have), len(_added),
                           bars[-1][0]))
                holes = sorted(
                    set(holes) | {h for h in _th
                                  if h not in {b[0] for b in bars}})
            # Authoritative fill (2026-11-25): a day the feed
            # timestamped but returned no bar for is filled from
            # the exchange's official history before anything is
            # judged — the SNDK split holes are the first case.
            holes = [h for h in holes
                     if cutoff.isoformat() <= h <= cap_iso]
            if holes:
                bars, _filled, _unfilled = fill_daily_holes(
                    key, symbol, bars, holes,
                    bars[0][0], cap_iso)
            # Suspect stubs (2026-12-01): a day the feed BOTH
            # nulled and carried a bar for (the 2026-11-30
            # futures response: duplicate timestamps, one null,
            # one a thin Globex stub) contradicted itself — a
            # cross-checked fill replaces the stub; a stub no
            # fill can replace stands, logged, for the verify
            # step's cross-checks to judge.
            stub_dates = [h for h in holes
                          if h in {b[0] for b in bars}]
            if stub_dates:
                log("  SUSPECT stub day(s) for %s (feed nulled "
                    "and carried the same day): %s"
                    % (key, ", ".join(stub_dates)))
                bars, _rf, _ru = failover_fill(
                    key, symbol, bars, stub_dates,
                    bars[0][0], cap_iso,
                    replace=True)
            # Finalization discipline: name any bar this market
            # has not finished settling yet. It publishes (the
            # file's contract is the last completed US session)
            # as a provisional bar; the next run re-fetches it,
            # and the revision check logs how it settled.
            final_day = final_through_for(symbol, today, now_utc)
            provisional = [b[0] for b in bars
                           if b[0] > final_day.isoformat()]
            if provisional:
                log("  PROVISIONAL bar(s) for %s: %s — this "
                    "market's day has not closed and settled "
                    "yet (final through %s); the next run "
                    "revises them and the revision is logged"
                    % (key, ", ".join(provisional),
                       final_day.isoformat()))
        except Exception as exc:
            log("  FAILED: %s" % exc)
            if key in d_previous and d_previous[key].get("bars"):
                d_series[key] = d_previous[key]
                d_kept_old.append(key)
                log("  keeping previous daily series (%d bars, through %s)"
                    % (len(d_previous[key]["bars"]),
                       d_previous[key]["bars"][-1][0]))
            elif key in BAND_KEYS:
                # Same first-run rule as the weekly loop: a band
                # instrument with no data yet skips, never fails.
                log("  band instrument %s has no daily data this run "
                    "— skipping it (the run continues)" % key)
            elif key in SUB_ONLY_KEYS:
                # Same first-run rule as the weekly loop.
                log("  submitted ticker %s has no daily data this "
                    "run — skipping it (the run continues)" % key)
            else:
                d_missing.append(key)
            time.sleep(1)
            continue
        log("  %d daily bars, %s .. %s, last close %.2f"
            % (len(bars), bars[0][0], bars[-1][0], bars[-1][4]))
        entry = {"name": name, "symbol": symbol, "bars": bars}
        if key in NDX_ONLY_KEYS:
            entry["ndx"] = True
        if key in CONGRESS_ONLY_KEYS:
            entry["cgx"] = True
        if key in BAND_KEYS:
            entry["band"] = True
        if key in SUB_ONLY_KEYS:
            entry["sub"] = True
        try:
            pe = pe_for(key, symbol, bars)
        except Exception as exc:
            log("  P/E FAILED for %s: %s" % (key, exc))
            pe = None
        if pe is None and key in d_previous:
            prev = d_previous[key]
            prev_bars = prev.get("bars") or []
            prev_pe = prev.get("pe")
            if prev_pe and len(prev_pe) == len(prev_bars) and \
                    [b[0] for b in prev_bars] == \
                    [b[0] for b in bars[:len(prev_bars)]]:
                pe = list(prev_pe) + [None] * (len(bars) - len(prev_pe))
                log("  P/E carried over from the previous daily file for %s" % key)
        if pe is not None:
            entry["pe"] = pe
            log("  P/E: %d of %d days computable"
                % (sum(1 for v in pe if v is not None), len(pe)))
        elif key not in BENCHMARK_KEYS and symbol not in PE_EXCLUDE:
            log("  P/E: none computable for %s" % key)
        d_series[key] = entry
        time.sleep(1)  # be polite to the endpoint

    if d_missing:
        log("NO DAILY DATA for %s — leaving the previous %s untouched "
            "(the weekly %s above is unaffected)."
            % (", ".join(d_missing), daily_path, out_path))
        return 1

    # ---- Failover pass (2026-12-01) ----
    # The in-loop fill covers the days Yahoo timestamped but
    # nulled. This pass covers the other hole shapes: a day
    # Yahoo omitted entirely, a day no source had posted yet
    # when the loop ran — any expected trading day still
    # missing from a built series. Expected days are computed
    # exactly as guard_dates_daily computes them (the market's
    # own consensus, unioned with the previous file's SPX
    # dates), so the pass attempts precisely the days the
    # guard will demand; the guard then judges the result,
    # unchanged. EURO is skipped (the guard judges it by the
    # week; its in-loop holes already had their attempt), and a
    # series kept whole from the previous file is left verbatim
    # — filling it would mix two runs' data.
    _win_start = (through_day
                  - timedelta(days=DATE_GUARD_WINDOW_DAYS)
                  ).isoformat()
    _sets = {k: {b[0] for b in (v or {}).get("bars") or []}
             for k, v in d_series.items()}
    _us_keys = [k for k in d_series if k != "BTC"]
    _span = {}
    for _k in _us_keys:
        _ds = _sets.get(_k) or set()
        if _ds:
            _span[_k] = (min(_ds), max(_ds))
    _expected = set()
    _day = date.fromisoformat(_win_start)
    while _day <= through_day:
        _iso = _day.isoformat()
        if _day.weekday() < 5:
            _elig = [k for k in _us_keys
                     if k in _span and _span[k][0] <= _iso
                     <= through_day.isoformat()]
            if _elig and sum(1 for k in _elig
                             if _iso in _sets.get(k, set())) \
                    >= 0.5 * len(_elig):
                _expected.add(_iso)
        _day += timedelta(days=1)
    _prev_spx = {b[0] for b in (d_previous.get("SPX")
                               or {}).get("bars") or []}
    _expected |= {d for d in _prev_spx
                  if _win_start <= d <= through_day.isoformat()}
    for key, symbol, name in ALL_INSTRUMENTS:
        if key == "EURO" or key in d_kept_old:
            continue
        entry = d_series.get(key)
        if not entry or not entry.get("bars"):
            continue
        bars = entry["bars"]
        have = {b[0] for b in bars}
        first = bars[0][0]
        if key == "BTC":
            want = []
            _dd = max(date.fromisoformat(_win_start),
                      date.fromisoformat(first))
            while _dd <= through_day:
                if _dd.isoformat() not in have:
                    want.append(_dd.isoformat())
                _dd += timedelta(days=1)
        else:
            want = sorted(d for d in _expected
                          if first <= d
                          and cutoff.isoformat() <= d
                          and d not in have)
        if not want:
            continue
        new_bars, filled, unfilled = failover_fill(
            key, symbol, bars, want, first,
            through_day.isoformat())
        if filled:
            entry["bars"] = new_bars
            # P/E realign, mirroring the build loop: recompute
            # from the refilled bars; if that fails, carry the
            # previous file's array over only when it aligns
            # with the refilled prefix, else drop it (a stale
            # P/E array beside new bars would misalign
            # silently).
            try:
                pe = pe_for(key, symbol, new_bars)
            except Exception as exc:
                log("  P/E FAILED for %s after failover fill "
                    "(%s)" % (key, exc))
                pe = None
            if pe is None and key in d_previous:
                prev = d_previous[key]
                prev_bars = prev.get("bars") or []
                prev_pe = prev.get("pe")
                if prev_pe and len(prev_pe) == len(prev_bars) \
                        and [b[0] for b in prev_bars] == \
                        [b[0] for b in new_bars[:len(prev_bars)]]:
                    pe = list(prev_pe) + [None] * (
                        len(new_bars) - len(prev_pe))
                    log("  P/E carried over from the previous "
                        "daily file for %s" % key)
            if pe is not None:
                entry["pe"] = pe
            elif "pe" in entry:
                del entry["pe"]
            log("  FAILOVER: %s filled %d day(s) (%s); %d "
                "still unfilled"
                % (key, len(filled), ", ".join(filled),
                   len(unfilled)))

    # Earnings state for the adopted B1 door / S4 veto: events
    # built from the same companyfacts this run already pulled
    # for P/E (the full document is cached per CIK in pe_for;
    # TSM, which the P/E path excludes by rule, is fetched here
    # on its own). Any failure leaves that name's signals
    # without the door/veto this run — logged, never silent —
    # and never touches the price or P/E data.
    earn_states = {}
    for key in EARNINGS_KEYS:
        entry = d_series.get(key)
        if not entry or not entry.get("bars"):
            continue
        try:
            if key in LOCAL_EARNINGS_FACTS:
                facts = _local_earnings_facts(key)
                if facts is None:
                    log("  earnings: local facts for %s could not "
                        "be loaded — no door/veto" % key)
                    continue
            else:
                cik = cik_map.get(key) or cik_map.get(
                    key.replace(".", "-"))
                if not cik:
                    log("  earnings: no CIK for %s — no door/veto"
                        % key)
                    continue
                facts = full_facts_cache.get(cik)
                if facts is None:
                    facts = fetch_edgar_json(EDGAR_FACTS_URL % cik)
                    full_facts_cache[cik] = facts
                    time.sleep(0.15)  # SEC fair access, as in pe_for
            events = build_earnings_events(key, facts)
            state = earnings_daily_state(
                events, [b[0] for b in entry["bars"]])
            if state is None:
                log("  earnings: %s — %d prints, none tradable on "
                    "its bars; no door/veto" % (key, len(events)))
                continue
            earn_states[key] = state
            log("  earnings: %s — %d prints; door/veto state live"
                % (key, len(events)))
        except Exception as exc:
            log("  earnings FAILED for %s (%s) — its signals ship "
                "without the earnings door/veto this run"
                % (key, exc))

    # Sector RS regimes for the adopted R2 rotation veto: one
    # adjusted-close pull per mapped ETF, regimes built against
    # this run's own SPX bars (the study's construction). Like
    # the earnings state above, any failure is logged and
    # leaves that ETF's names without the veto this run — it
    # never touches the price or P/E data and never fails the
    # run.
    sector_data = {}
    spx_entry = d_series.get("SPX") or {}
    spx_bars = spx_entry.get("bars") or []
    if spx_bars:
        spx_dates = [b[0] for b in spx_bars]
        spx_closes = [float(b[4]) for b in spx_bars]
        for etf in _SECTOR_ETFS:
            try:
                etf_dates, etf_adj = fetch_yahoo_adjclose(
                    etf, d_period1, period2)
                if not etf_dates:
                    raise ValueError("no adjusted closes returned")
                regimes = _sector_rs_regimes(
                    etf_dates, etf_adj, spx_dates, spx_closes)
                names = [k for k, v in _SECTOR_ETF_OF.items()
                         if v == etf]
                for key in names:
                    sector_data[key] = (etf_dates, regimes)
                log("  sector: %s — %d adjusted closes; rotation "
                    "veto live for %s"
                    % (etf, len(etf_dates), ", ".join(sorted(names))))
            except Exception as exc:
                log("  sector FAILED for %s (%s) — its names ship "
                    "without the rotation veto this run" % (etf, exc))
            time.sleep(1)  # be polite to the endpoint
    else:
        log("  sector: no SPX series this run — the rotation "
            "veto is not applied")

    # Johnny's indicator: buy/sell signal dates on every daily
    # series, from this run's own bars, P/E and VIX (see the
    # indicator section above compute_pe).
    try:
        attach_indicator_signals(d_series, d_previous, earn_states,
                                 sector_data)
    except Exception as exc:
        # The dots are the daily file's purpose as much as the
        # bars: a file with signals missing or half-computed is a
        # truncated record (2026-11-23 rule) — fail the run and
        # let the previous file stand.
        log("ERROR: indicator signals failed (%s) — leaving the "
            "previous %s untouched rather than ship a daily file "
            "whose dots are missing or half-computed."
            % (exc, daily_path))
        return 1

    # Valuation sentences: computed from this run's bars and the
    # signals just attached, baked into the daily file beside
    # the buy/sell lists (see the valuation sentences section).
    try:
        attach_valuation_sentences(d_series)
    except Exception as exc:
        log("ERROR: valuation sentences failed (%s) — leaving "
            "the previous %s untouched rather than ship a daily "
            "file whose sentences are missing or half-computed."
            % (exc, daily_path))
        return 1

    # The daily file's `through` stamp (Johnny's ruling,
    # 2026-12-08): the last completed NYSE session PRESENT IN THE
    # FILE, taken from the equity series — the SPX series' own
    # last bar. SPX trades every NYSE session and is the file's
    # session reference (the sector regimes above and the date
    # guard's consensus both key on SPX dates). The previous
    # stamp — the max over ALL series — let BTC's weekend bars
    # carry it past the last session (BTC trades every calendar
    # day), and the outcome audit failed a complete file every
    # Monday. BTC's bars stay in the file untouched; its
    # freshness is judged against the calendar by the date guard
    # and against Coinbase by the outcome audit's btc-state
    # surface, never by this stamp. If SPX is somehow absent,
    # fall back to the max over the non-BTC series.
    _spx_bars = (d_series.get("SPX") or {}).get("bars") or []
    if _spx_bars:
        d_through = _spx_bars[-1][0]
    else:
        _eq_last = [s["bars"][-1][0] for k, s in d_series.items()
                    if k != "BTC" and s.get("bars")]
        d_through = max(_eq_last) if _eq_last else None
    d_output = {
        "last_updated": today.isoformat(),
        "source": "Yahoo Finance v8 chart API (query1.finance.yahoo.com), "
                  "daily OHLCV bars since 2000 (or the instrument's "
                  "first trading day); "
                  "completed days only. A bar the feed returns empty "
                  "for a trading day — or omits entirely — is filled "
                  "before publication from the failover sources (the "
                  "exchange's official history: Nasdaq, Coinbase for "
                  "BTC, CBOE for the VIX; FRED for the 10-year yield; "
                  "Stooq for futures, indexes and FX), and no filled "
                  "bar ships unless an independent source agrees "
                  "with it (the file's \"filled\" map names each "
                  "filled bar's source and cross-check). A day that "
                  "cannot be filled and cross-checked fails "
                  "the run rather than shipping with a hole. The "
                  "newest bar of a market whose day has not yet "
                  "closed and settled is provisional: the next run "
                  "re-fetches and revises it, and every revision is "
                  "logged. "
                  "P/E arrays: daily close / "
                  "trailing-twelve-month diluted EPS from SEC EDGAR "
                  "companyfacts, point-in-time by first filing date, "
                  "each period taken from its original filing and "
                  "split-adjusted to the prices' basis. Buy/sell "
                  "arrays: Johnny's indicator signal dates, computed "
                  "from these bars, P/E arrays and the VIX series",
        "through": d_through,
        "series": d_series,
        "nasdaq100": [ticker for ticker, _name in NASDAQ100],
        "congress": [key for key, _symbol, _name
                     in CONGRESS_INSTRUMENTS],
    }
    if FILLS:
        _filled_map = {}
        for _f in FILLS:
            _filled_map.setdefault(_f["key"], []).append(
                {"date": _f["date"], "source": _f["source"],
                 "check": _f["check"], "close": _f["close"]})
        d_output["filled"] = {k: _filled_map[k]
                              for k in sorted(_filled_map)}
    # ---- Sector Rotation block data (2026-12-02) ----
    # The daily file's "sectors" key (see build_sector_rotation
    # above): market context for the Finance page's Sector
    # Rotation block, riding this same run. Isolated like the
    # display layers below: a failure leaves the previous
    # payload standing and never touches the chart data.
    try:
        try:
            _prev_sectors = d_prev_doc.get("sectors")
        except NameError:
            _prev_sectors = None
        _sectors = build_sector_rotation(today, through_day,
                                         _prev_sectors)
        if _sectors:
            d_output["sectors"] = _sectors
        elif _prev_sectors:
            d_output["sectors"] = _prev_sectors
            log("sectors: build returned nothing — the previous "
                "payload stands")
    except Exception as exc:
        log("WARNING: sector rotation failed (%s) — the daily "
            "file ships without fresh sector data" % exc)

    for line in revision_report("daily", d_series, d_previous,
                                d_output["through"]
                                or through_day.isoformat()):
        log(line)
    shrink_problems = guard_no_shrink("daily", d_series, d_previous,
                                      d_output["through"], through_day,
                                      4)
    tagged = []
    date_problems = guard_dates_daily(d_series, d_previous, through_day,
                                      tagged)
    holds, refusals = classify_daily_problems(
        shrink_problems, date_problems, tagged, d_series, d_previous,
        d_prev_held, today.isoformat())
    if refusals:
        for p in refusals:
            log("GUARD: %s" % p)
        log("Refusing to publish a shrunken or stale %s — the "
            "previous file stands." % daily_path)
        return 1
    if holds:
        # Declared holds: each held series publishes its last
        # verified state — the previous file's entry, verbatim —
        # and the hold is declared in the file itself, dated and
        # reasoned, for the verify step and the page's readers to
        # see. Everything else in the file is this run's fresh
        # data. A clean night writes no "held" key at all, so a
        # clean night's file is byte-identical to the pipeline
        # before decoupling.
        for key in sorted(holds):
            d_series[key] = copy.deepcopy(d_previous[key])
            log("HOLD: %s publishes its last verified state through "
                "%s (first held %s) — %s"
                % (key, holds[key]["through"], holds[key]["first_held"],
                   holds[key]["reason"]))
        d_output["held"] = {key: holds[key] for key in sorted(holds)}
    d_tmp_path = daily_path + ".tmp"
    with open(d_tmp_path, "w") as fh:
        json.dump(d_output, fh, separators=(",", ":"))
    os.replace(d_tmp_path, daily_path)
    log("Wrote %s (%d instruments, through %s%s)."
        % (daily_path, len(d_series), d_output["through"],
           ", kept previous for: " + ", ".join(d_kept_old) if d_kept_old else ""))

    # ---- first-paint file: finance-chart-first.json ----
    # The small split of the daily file the Finance page paints
    # its first screen from (SPX since 2017 + every series' latest
    # dots). Isolated like the market context below: any failure
    # leaves the previous first-paint file standing and never
    # touches the chart files; the page falls back to the full
    # daily file whenever this one is missing.
    try:
        build_first_file(
            d_output, os.path.dirname(os.path.abspath(daily_path)),
            log=log)
    except Exception as exc:
        log("WARNING: first-paint file failed (%s) — previous "
            "finance-chart-first.json stands." % exc)

    # ---- per-symbol daily split: daily/ + manifest (split_daily.py) ----
    # The same daily document, re-emitted as one small file per
    # instrument plus a checksummed manifest, so the chart can one
    # day load a single series instead of the 54 MB monolith. The
    # monolith above is untouched and stays the chart's source until
    # the page's loader adopts the split; the two publish side by
    # side. NOT isolated the way the display layers below are: if
    # the split fails, the previous split stands next to a NEW
    # monolith, and the verify step's split proof (monolith vs
    # split, entry for entry) refuses the run — a mismatched pair
    # publishes neither file set.
    try:
        import split_daily
        split_daily.build_split_files(
            d_output, os.path.dirname(os.path.abspath(daily_path)),
            log=log)
    except Exception as exc:
        log("WARNING: daily split failed (%s) — previous daily/ "
            "files stand; the verify step will refuse this run "
            "because the split no longer matches the monolith."
            % exc)

    # ---- market context: finance-context.json (market_context.py) ----
    # Insider clusters, universe breadth, high-yield spread — data
    # only, no signal consumes it. Isolated like the share
    # snapshots above: any failure leaves the previous context
    # file standing and never touches the chart files. The
    # workflow's commit step picks the file up once its name
    # joins the git add line, exactly as the daily file did.
    try:
        import market_context
        market_context.build_context_file(
            d_series, os.path.dirname(os.path.abspath(daily_path)),
            log=log)
    except Exception as exc:
        log("WARNING: market context failed (%s) — previous "
            "finance-context.json stands." % exc)

    # ---- intraday sessions: finance-intraday.json (fetch_intraday.py) ----
    # The last five 04:00-20:00 ET sessions of 1-minute bars for the
    # chart's primary series — the Daily 1D / 1W ranges draw from
    # it. Isolated like the market context above: any failure
    # leaves the previous intraday file standing (the chart falls
    # back to daily bars for any series the file lacks) and never
    # touches the chart files. The workflow's commit step picks
    # the file up once its name joins the git add line.
    try:
        import fetch_intraday
        fetch_intraday.build_intraday_file(
            d_series, os.path.dirname(os.path.abspath(daily_path)),
            log=log)
    except Exception as exc:
        log("WARNING: intraday sessions failed (%s) — previous "
            "finance-intraday.json stands." % exc)

    # ---- fine intraday layers: fine30/ + fine60/ (fetch_fine.py) ----
    # Per-series 30-minute (~60 days) and 60-minute (~730 days)
    # bars for the chart's longer ranges — a display layer only:
    # indicators, signals and the readout keep computing from the
    # daily file above. Isolated like the intraday sessions above:
    # any failure leaves the previous fine files standing (the
    # chart falls back to daily bars wherever a fine file is
    # missing or stale) and never touches the chart files. The
    # workflow's commit step picks the files up once fine30 and
    # fine60 join the git add line.
    try:
        import fetch_fine
        fetch_fine.build_fine_files(
            d_series, os.path.dirname(os.path.abspath(daily_path)),
            log=log)
    except Exception as exc:
        log("WARNING: fine layers failed (%s) — previous fine30/ "
            "and fine60/ files stand." % exc)
    return 0


if __name__ == "__main__":
    sys.exit(main())
