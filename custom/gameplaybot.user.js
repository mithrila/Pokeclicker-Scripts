// ==UserScript==
// @name          [Pokeclicker] Gameplay Bot
// @namespace     Pokeclicker Scripts
// @author        mithrila
// @description   A "brain over arms" orchestrator that plays the game end-to-end: interprets quests, drives progression (routes, gyms, dungeons, regions), shops for resources, orchestrates the activity scripts (farm, mine, hatchery, frontier, safari, Pokérus), and delegates execution to the existing Ephenia scripts.
// @copyright     https://github.com/mithrila/Pokeclicker-Scripts
// @license       GPL-3.0 License
// @version       0.11.0
//
// @homepageURL   https://github.com/mithrila/Pokeclicker-Scripts/
// @supportURL    https://github.com/mithrila/Pokeclicker-Scripts/issues
// @downloadURL   https://raw.githubusercontent.com/mithrila/Pokeclicker-Scripts/master/custom/gameplaybot.user.js
// @updateURL     https://raw.githubusercontent.com/mithrila/Pokeclicker-Scripts/master/custom/gameplaybot.user.js
//
// @match         https://www.pokeclicker.com/
// @icon          https://www.google.com/s2/favicons?domain=pokeclicker.com
// @grant         unsafeWindow
// @run-at        document-idle
// ==/UserScript==

/* ============================================================================
 *  GAMEPLAY BOT  (Phase 2 complete — core loop + activity orchestration + gym repeats)
 * ----------------------------------------------------------------------------
 *  The bot is the decision-maker. It does NOT re-implement clicking, gym
 *  battles, or dungeon pathfinding — those are delegated to the existing
 *  scripts:
 *
 *    • Enhanced Auto Clicker  -> route/gym/dungeon clicking + auto-dungeon
 *    • Auto Quest Completer   -> quest list management (start/claim/refresh)
 *
 *  The bot decides WHERE to be and WHAT to do, then sets the right toggles:
 *
 *    1. Progression  : walk the next gym's unlock chain (route kills,
 *                      dungeon clears, trainer battles, and the town
 *                      access gates — e.g. Indigo Plateau for the Elite
 *                      Four) -> challenge each gym once unlocked and
 *                      beatable -> beat the Champion -> advance region.
 *                      Once the region's Elite Four has fallen, idle time
 *                      becomes GYM REPEATS: EAC's auto-gym loops the
 *                      region's best gym — its auto-gym override pays the
 *                      FULL money reward per win and charges nothing —
 *                      while the gym's Clear Gym achievements (10/100/
 *                      1000 clears, weights 1/2/3) feed its region's
 *                      achievement pool: a PERMANENT global multiplier on
 *                      exp, money, dungeon tokens and click attack for the
 *                      rest of the run. Sessions run in batches of 10 wins
 *                      (one achievement tier) so quests, hunts and dens
 *                      still get their windows between batches; a gym that
 *                      exhausted its pool (1000 clears) is skipped — money
 *                      alone isn't worth a session; a loss paces the retry
 *                      like a progression gym.
 *    2. Quests       : follow the active quest line's current quest (route
 *                      grinding, gym challenges, dungeon runs, talking to
 *                      NPCs, capturing a specific Pokémon on its spawn
 *                      route, and rival trainer battles — the party grows
 *                      for them on the best route while they aren't
 *                      winnable yet, so the line never falls silent onto
 *                      the default grind), then any other active list
 *                      quests. Remaining quest types complete passively
 *                      through battling. A quest-line goal that is ONLY a
 *                      party-growth grind yields to the quest list while
 *                      the Pokédex pipeline is grounded — the quests earn
 *                      the QP and their kills grow the party just the
 *                      same. When the line's step maps to no goal, the
 *                      overlay says WHY (line: <name> step N — ...).
 *                      The bot also runs the random quest LIST lifecycle:
 *                      claim completed quests (QP income), begin workable
 *                      ones into free slots (actionable first, then by
 *                      reward), recycle a dead or CLOGGED list, and yield
 *                      a den quest whose dungeon SKIPPED it (two straight
 *                      failures — the party can't win it yet) — freeing
 *                      its slot for the short workable quests in the list.
 *                      The global run cooldown does NOT yield a quest
 *                      goal: a line or list step that needs a clear
 *                      re-enters the den as soon as the run ends.
 *                      Oak Items are equipped AS SOON AS they unlock —
 *                      the active quests' items first (a "Use Oak Item"
 *                      quest only counts an item's uses while it is
 *                      active), then every other unlocked item fills the
 *                      free slots: the bonuses are permanent and an item
 *                      only gains EXP while equipped, so a stocked slot
 *                      is a leveling slot. Equipped items are leveled
 *                      when the EXP and the wallet allow; the overlay
 *                      shows each equipped item's EXP progress, and the
 *                      Log Book says when an item is EXP-full but the
 *                      wallet is the thing holding it back.
 *    2b.Trainers     : challenge trainer battles (rivals etc.) when unlocked
 *                      — some expire once a badge is earned, so they outrank
 *                      gym challenges, and the bot grinds their unlock routes
 *                      before that badge lands (Gary: 10 Route 22 kills
 *                      before any Boulder badge).
 *    3. Dungeons     : run dungeons when tokens are available (or a guide is
 *                      hired), on a cooldown so it doesn't spam them. While
 *                      the Pokédex pipeline is grounded at home (eggs/stones
 *                      resolving), optional runs wait — the wallet saves for
 *                      the chain dungeon and the routes keep earning. A run
 *                      whose pathfinding froze (timer + encounters + chests
 *                      unchanged for 60s) is exited early instead of paying
 *                      the 300s cap. The forced exit ends the run INLINE —
 *                      cooldown, fail count (two straight → 10-min skip),
 *                      retry pacing — and suppresses EAC's re-arm during
 *                      the transition: the tick reads the game state once,
 *                      so re-arming there had EAC re-enter the den before
 *                      the state could leave, the run-end branch never
 *                      fired, and the fail counter never grew (the endless
 *                      Viridian Forest exit → re-enter loop).
 *                      The cooldown paces the OPTIONAL pass
 *                      and the dex hunt (which skips resting dens itself, so
 *                      a rare native can't spin the bot through immediate
 *                      re-entries) — it does NOT hold a quest-line or list
 *                      step back: a step that needs a clear re-enters the
 *                      moment the run ends, tokens permitting. Only a den
 *                      that SKIPPED a quest (two straight failures) yields
 *                      it, to the short workable ones in the list.
 *    4. Shopping     : keep the Poké Ball baseline stocked (catching drives
 *                      attack, tokens, EVs, Pokédex and quests) plus the
 *                      ball type an in-progress Buy Poké Balls quest asks
 *                      for. The catch rotation throws Poké Balls by default
 *                      and a quest's ball only while that quest is active —
 *                      the quest's ball is bought in its REMAINING cumulative
 *                      need (stock already in the bag doesn't count toward
 *                      the purchase quest), so a full bag can't stall it.
 *                      Reward Ultra/Master balls are never spent on routine
 *                      captures — so no defeated Pokémon goes uncaptured
 *                      and the wallet isn't drained on premium balls.
 *                      Key items are bought as soon as affordable, the
 *                      EXPLORER KIT first — it unlocks the Underground /
 *                      auto-miner — and while the kit is unbought every
 *                      other quest-point purchase (egg refills, evolution
 *                      stones) HOLDS its QP, so the 5000 can actually be
 *                      reached instead of sipped away 1000 at a time.
 *                      Shop Pokémon (v0.10.0) are SAVED FOR: the bot
 *                      targets the cheapest money/QP shop Pokémon it
 *                      doesn't own yet (Deoxys (Clone) 100 QP → … →
 *                      Magikarp 50k money), reserves its price against
 *                      every same-currency spender (ball restock, quest
 *                      balls, Oak level-ups, egg/stone holds), and buys
 *                      it the moment the wallet covers it — the target
 *                      is the only unconstrained claimant, so savings
 *                      always complete first.
 *    4b.Gems         : the Gem Case (Earth Badge) opens 18 per-type
 *                      wallets — battle wins pay the defeated Pokémon's
 *                      type (double for single-type), mine plates sell
 *                      for type gems. The bot buys every affordable gem
 *                      DEAL (flutes, Mega Stones, Silvally forms, the
 *                      Deoxys/Magikarp gem deals — Heat-badge gated),
 *                      then mops up with type UPGRADES (+0.1 matchup
 *                      multiplier per level, max 10, (level+1)×500 gems
 *                      of that type). A GainGemsQuest steers the
 *                      DEFAULT GRIND to the hardest one-shottable route
 *                      whose spawns include that type; the goal line
 *                      shows the wallet total or the quest's progress.
 *    5. Navigation   : moveToRoute / moveToTown / travelToNextRegion.
 *    6. Activities   : P2 — orchestrate the EXISTING activity scripts the
 *                      same way EAC/AQC are orchestrated (the bot's setting
 *                      is the master switch; the desktop loads scripts by
 *                      their localStorage flag, so changes apply on the
 *                      next restart): Simple Auto Farmer, Enhanced Auto
 *                      Mine, Enhanced Auto Hatchery, Auto Battle Frontier,
 *                      Auto Safari Zone, Perky Pokerus Pandemic. Each
 *                      script's own automation toggles
 *                      are force-synced once per session so the loops run
 *                      (the farmer's replant mode is EXCLUSIVE with
 *                      plant/harvest, so it is synced OFF);
 *                      manual button changes survive the session. The
 *                      mine additionally gets a self-heal pass: the mine
 *                      script reads its toggle at LOAD time, so a
 *                      bot-written toggle needs a restart to take effect
 *                      — the bot clicks the script's own button instead
 *                      (the fast cure), points the mine selector at
 *                      Chaos Cavern (the always-instant-discovery type)
 *                      once per session, and reports why the mine is
 *                      idle (no kit / not injected / paused /
 *                      discovering / running with N layers). The farm
 *                      gets a decision pass of its own (v0.9.0): berry
 *                      selection follows the active HarvestBerriesQuest
 *                      (the soonest-to-finish one wins; otherwise Cheri,
 *                      the best-rate berry), every affordable plot is
 *                      unlocked cheapest-Farm-Point-first (1 → 25 plots
 *                      is the farm's biggest lever), and wanderers on
 *                      ripe plots are caught — free Farm Points, tokens,
 *                      EVs and dex entries, and a shiny plants a Starf.
 *                      Flags and toggles are ALSO pre-synced at the bot's own
 *                      injection time, so scripts the desktop processes
 *                      after the bot start in the same launch; the overlay
 *                      marks pending ones ↻ (flag set, restart pending).
 *                      Their states are surfaced on the status overlay, and the
 *                      frontier/safari game states are handled by those
 *                      scripts (best-effort clicking otherwise).
 *    7. Pokédex hunt : complete the regional dex before traveling. Route
 *                      (fishing-rod aware) and dungeon passes catch wild
 *                      natives — the dungeon pass only targets dungeons of
 *                      the CURRENT region (a cross-region den like Galar's
 *                      Max Lair can't be reached while the dex gate keeps
 *                      the player home, and its 33.9M-token cost turned the
 *                      hunt into an endless token farm); a den the prep walk
 *                      cannot unlock yet (its town gated by a quest-line
 *                      step) likewise yields to a closer source instead of
 *                      farming tokens for a den it cannot enter — Nidoking's
 *                      den chain (Pinkan Mountain → ... → Pattern Bush)
 *                      dead-ends at Celio's Errand while its Route 3
 *                      prevolution waits); the HATCHERY passes
 *                      fill the rest — egg
 *                      items for natives that only hatch (Mystery eggs
 *                      excluded — not worth the QP), evolution stones (and
 *                      catching the prevolution) for natives reached by
 *                      evolving, breeding the adult for babies, and
 *                      mine-and-revive for fossils. Evolution sources are
 *                      followed TRANSITIVELY to the closest catchable
 *                      ancestor (Nidoking -> Nidorino -> Nidoran(M), which
 *                      spawns on Route 3), and the pipeline reports its
 *                      SPECIFIC blocker — a dry QP wallet, a stone shop not
 *                      stocked yet — on the overlay and in the Log Book
 *                      instead of grinding silently on a generic note.
 *                      While any of those sources is still resolving the
 *                      blimp stays grounded and the bot keeps playing at home.
 *                      Grounded, a workable quest outranks the hunt's slower
 *                      targets (rare dungeon natives, source-chain
 *                      prevolutions, token farms) — the quest earns the QP
 *                      the pipeline waits on. A direct route catch (every
 *                      kill a capture) keeps its priority.
 *
 *  A ~1s decision tick evaluates a priority-ordered goal and executes it
 *  idempotently. A small status overlay + a Scripts settings tab are provided.
 * ========================================================================== */

/* ------------------------------------------------------------------ defaults */

const GAMEPLAYBOT_VERSION = '0.11.0';

const GAMEPLAYBOT_SETTINGS_DEFAULTS = {
    tickRate: 1000,        // ms between decision ticks
    gymThreshold: 1.0,     // caution: challenge a gym when teamHP * this fits in GYM_TIME damage
    doGyms: true,          // challenge gyms for badges (progression)
    doGymRepeats: true,    // repeat gyms after the Elite Four (achievement buff + money)
    doTravel: true,        // advance to the next region when able
    doQuests: true,        // prioritize gym/dungeon/token quests
    doDungeons: true,      // run dungeons for tokens/loot/EVs
    dungeonInterval: 180,  // seconds between optional dungeon runs
    doShopping: true,      // auto-buy balls (Poké + Great) and shop items
    doShopPokemon: true,   // save for + buy shop Pokémon (auto, cheapest first)
    doGems: true,          // gem deals + type upgrades + gem-quest grind bias
    doKeyItems: true,      // auto-buy key items with quest points
    doTempBattles: true,   // challenge trainer battles (rival Gary & co.)
    doCatchFilters: true,  // give every catch filter a ball (no wasted kills)
    ballKeep: 1000,        // minimum stock of EACH ball type
    ballBatch: 1000,       // how many to buy per restock
    pokedexFirst: true,    // hunt missing regional dex Pokémon before traveling
    doEggHunt: true,       // buy/stock eggs for missing dex natives that hatch from them
    doEvoHunt: true,       // trigger evolutions (and catch prevolutions) for missing dex natives
    // P2 — activity orchestration (master switches for the existing
    // activity scripts; see GAMEPLAYBOT_ACTIVITIES)
    doFarm: true,          // Simple Auto Farmer: plant/harvest
    doMine: true,          // Enhanced Auto Mine: mine + auto-sell treasure
    doHatchery: true,      // Enhanced Auto Hatchery: eggs/breeding/PKRS mode
    doFrontier: true,      // Auto Battle Frontier
    doSafari: true,        // Auto Safari Zone
    doPokerus: true,       // Perky Pokerus Pandemic: Pokérus spreads from any contagious egg
};

const GAMEPLAYBOT_SETTING_DEFS = [
    { key: 'tickRate',        label: 'Decision interval (ms)',            type: 'number', min: 250,  max: 10000, step: 250 },
    { key: 'gymThreshold',    label: 'Gym challenge caution (× gym team HP)', type: 'number', min: 0.25, max: 3, step: 0.05 },
    { key: 'doGyms',          label: 'Challenge gyms (progression)',      type: 'bool' },
    { key: 'doGymRepeats',    label: 'Repeat gyms after the Elite Four (buff + money)', type: 'bool' },
    { key: 'doTravel',        label: 'Advance regions when ready',        type: 'bool' },
    { key: 'doQuests',        label: 'Follow quest line & active quests', type: 'bool' },
    { key: 'doDungeons',      label: 'Run dungeons',                      type: 'bool' },
    { key: 'dungeonInterval', label: 'Dungeon interval (seconds)',        type: 'number', min: 30,   max: 3600,  step: 30 },
    { key: 'doShopping',      label: 'Auto-shop Poké Balls',              type: 'bool' },
    { key: 'doShopPokemon',   label: 'Save for & buy shop Pokémon (auto)', type: 'bool' },
    { key: 'doGems',          label: 'Gem automation (deals, upgrades, gem quests)', type: 'bool' },
    { key: 'doKeyItems',      label: 'Auto-buy key items (quest points)', type: 'bool' },
    { key: 'doTempBattles',   label: 'Challenge trainer battles',         type: 'bool' },
    { key: 'doCatchFilters',  label: 'Manage catch filters (balls)',      type: 'bool' },
    { key: 'ballKeep',        label: 'Keep at least (per ball type)',     type: 'number', min: 0,    max: 1000000, step: 100 },
    { key: 'ballBatch',       label: 'Restock batch size',                type: 'number', min: 1,    max: 100000,  step: 100 },
    { key: 'pokedexFirst',    label: 'Pokédex first (hunt missing before travel)', type: 'bool' },
    { key: 'doEggHunt',       label: 'Egg hunt (stock eggs for missing dex natives)', type: 'bool' },
    { key: 'doEvoHunt',       label: 'Evolution hunt (trigger evos / catch prevolutions)', type: 'bool' },
    { key: 'doFarm',          label: 'Farm automation (Simple Auto Farmer)',        type: 'bool' },
    { key: 'doMine',          label: 'Mine automation (Enhanced Auto Mine)',        type: 'bool' },
    { key: 'doHatchery',      label: 'Hatchery automation (Enhanced Auto Hatchery)', type: 'bool' },
    { key: 'doFrontier',      label: 'Battle Frontier (Auto Battle Frontier)',      type: 'bool' },
    { key: 'doSafari',        label: 'Safari Zone (Auto Safari Zone)',              type: 'bool' },
    { key: 'doPokerus',       label: 'Pokérus spreading (Perky Pokerus Pandemic)',  type: 'bool' },
];

// P2 activity orchestration table: bot setting -> existing activity script.
// The setting is the master switch (same enable pattern as EAC/AQC: the
// desktop loads scripts by their localStorage flag at startup, so flag
// changes apply on the next restart). `toggles` are the script's own
// automation switches — force-synced ONCE per session (they're read at
// init, so a change also needs a restart) so the loops actually run;
// manual button changes survive the session, and the bot re-syncs after
// a restart. `defaults` seed a value only when absent — never fighting
// the user's pick (autoPlantSelected: BerryType index, 0 = Cheri, the
// game's default berry). Since v0.9.0 farmPass MANAGES autoPlantSelected
// actively (the harvest quest's berry, else Cheri) — the seed only
// covers the window before the first farm pass.
const GAMEPLAYBOT_ACTIVITIES = [
    { key: 'doFarm',         script: 'simpleautofarmer',     label: 'Farm',
        // SAF's autoFarmTick runs REPLANT *instead of* plant/harvest — the
        // modes are exclusive (the script's own buttons cascade each other
        // off), so force-syncing all three ON left the farm replanting only.
        // The bot wants the full loop (plant the selected berry, harvest
        // everything ripe): replant is synced OFF; a user who prefers
        // replant mode toggles it in-session (manual changes win until the
        // next restart).
        toggles: [['autoPlantState', true], ['autoHarvestState', true], ['autoReplantState', false]],
        defaults: [['autoPlantSelected', 0]] },
    { key: 'doMine',         script: 'enhancedautomine',     label: 'Mine',
        toggles: [['autoMineState', true], ['autoSellTreasure', true]] },
    { key: 'doHatchery',     script: 'enhancedautohatchery', label: 'Hatchery',
        toggles: [['autoHatchState', true], ['autoEgg', true], ['autoFossil', true], ['pokerusModeState', true]] },
    { key: 'doFrontier',     script: 'autobattlefrontier',   label: 'Frontier' },
    { key: 'doSafari',       script: 'autosafarizone',       label: 'Safari' },
    { key: 'doPokerus',      script: 'perkypokeruspandemic', label: 'PKRS' },
];

// How many wins one gym-repeat session runs before the bot releases the
// session and re-evaluates its goals. 10 matches the first Clear Gym
// achievement tier (10 clears), so each batch lands a visible achievement
// milestone — and the release window lets quests/hunts/dens claim the bot
// between batches instead of an endless free-restart loop.
const GAMEPLAYBOT_GYM_REPEAT_BATCH = 10;

// Ball stock below which the baseline restock IGNORES the shop-Pokémon
// savings reserve: a stalled capture engine starves money, tokens and
// the dex, so a floor of cheap insurance balls (100 × 100 money) wins
// over the pending target.
const GAMEPLAYBOT_BALL_URGENT = 100;

// How many of each needed egg item to keep in stock. The hatchery consumes an
// egg per placement; the bot re-tops between ticks, so a small buffer keeps the
// pipeline flowing without draining quest points.
const GAMEPLAYBOT_EGG_BUFFER = 2;

/* --------------------------------------------------------------------- bot */

const GameplayBot = {
    /* ----- runtime state ----- */
    settings: {},
    running: true,
    goal: null,
    dexHoldHint: null,        // overlay note: why the blimp is grounded (specific blocker or generic)
    lastDexBlockNote: null,   // last note value (change detection for the log)
    lastDexBlockNoteAt: 0,    // throttle for the note's log entry
    c: {},                    // per-tick cached game state
    tickCount: 0,
    recentActions: [],

    pendingGym: null,         // { gym } while a bot-started gym battle runs
    gymCooldown: {},          // townName -> timestamp (ms) after a loss
    gymRepeatActive: false,   // an EAC auto-gym repeat session is armed/running
    gymRepeatEntered: false,  // gs === gym was observed during the session
    gymRepeatGym: null,       // the gym the session is repeating
    gymRepeatWinsAtStart: 0,  // clears at arm time (batch-release threshold)
    pendingTempBattle: null,  // { battle } while a bot-started trainer battle runs
    tempBattleCooldown: {},   // battleName -> timestamp (ms) after a loss
    tempBattleLosses: {},     // battleName -> consecutive losses (paces retries)
    dungeonRunActive: false,
    dungeonEntered: false,      // a run counts only once gs === dungeon was seen
    dungeonRetryUntil: 0,       // pacing after a start that never took
    chainRetryUntil: 0,         // short pacing after a LOST chain run (losses retry soon; wins move the chain on)
    dungeonRunChain: false,     // the in-flight run belongs to the gym chain (vs. an optional run)
    dungeonFails: {},           // consecutive failed/never-started runs per dungeon
    dungeonSkipUntil: {},       // a dungeon that keeps failing is skipped for a while
    dungeonRunSig: null,        // frozen-run watchdog: last run signature (timer+encounters+chests)
    dungeonRunMovedAt: 0,       // frozen-run watchdog: when the signature last changed
    dungeonForceExitAt: 0,      // when a run was force-exited (frozen/cap) — suppresses the EAC re-arm during the transition
    lastFingerprint: null,      // progress watchdog: last observable state snapshot
    lastProgressAt: 0,          // when the fingerprint last changed
    noProgressFor: 0,           // seconds since the last change (overlay)
    activeDungeonName: null,
    dungeonCooldownUntil: 0,
    dungeonStartedAt: 0,
    dungeonClearsAtStart: 0,
    travelCooldownUntil: 0,
    lastGoalKey: '',          // goal-change stream: dedupe key of the logged goal
    lastGoalLogAt: 0,         // goal-change stream: throttle (15s minimum gap)
    logbookMarkerAt: 0,       // when the "bot is here" Log Book entry was written
    logbookDiag: '',          // last Log Book bridge failure (shown on overlay)
    prepDiag: '',              // why gym prep returned null (status line)
    questLineDiag: '',         // why the active quest line isn't driving (status line)
    dexCache: null,            // cached Pokédex progress (refreshed every 30s)
    dexCacheAt: 0,
    purposeCache: null,        // optional-dungeon purpose checks (60s TTL)
    dungeonSpawnCache: null,   // cached dungeon → Pokémon spawn map (60s TTL)
    dungeonSpawnCacheAt: 0,

    deps: {},                 // dependency status for the UI
    activityApplied: {},      // activity script -> toggles force-synced this session
    mineDiag: null,           // live mine pipeline diagnostic (status overlay)
    lastMineDiag: null,       // last LOGGED mine diagnostic (change-triggered)
    lastMineDiagAt: 0,
    mineTypeApplied: false,   // autoSearchMineType synced to Chaos Cavern this session?
    farmDiag: null,           // live farm diagnostic (status overlay)
    lastFarmDiag: null,       // last LOGGED farm diagnostic (change-triggered)
    lastFarmDiagAt: 0,
    shopMonDiag: null,        // live shop-Pokémon saving diagnostic (goal line)
    lastShopMonDiag: null,    // last LOGGED shop-Pokémon diagnostic
    lastShopMonDiagAt: 0,
    shopMonDoneLogged: false, // "every shop Pokémon is owned" logged once
    gemDiag: null,            // live gem diagnostic (goal line)
    lastGemDiag: null,        // last LOGGED gem diagnostic
    lastGemDiagAt: 0,
    gemUnlockedLogged: false, // "Gem Case open" logged once
    gemMaxLogged: {},         // "type:effect" columns whose upgrades maxed (logged once)
    depsRetryAt: 0,
    restartPending: false,

    _loop: null,
    _lastErrorAt: 0,
    _lastErrorCtx: '',
    _lastQuestRefresh: 0,      // questListPass paid-refresh rate limiter

    /* ====================================================== lifecycle ==== */

    init() {
        // Load persisted settings
        for (const def of GAMEPLAYBOT_SETTING_DEFS) {
            this.settings[def.key] = loadSetting('gameplaybot_' + def.key, GAMEPLAYBOT_SETTINGS_DEFAULTS[def.key]);
        }
        this.running = loadSetting('gameplaybot_running', true);

        this.buildSettingsUI();
        this.buildStatusUI();

        // First dependency pass + start the decision loop
        this.ensureDependencies(true);
        this.startLoop();

        this.logAction('Gameplay Bot initialized');
        if (!App.isUsingClient) {
            // Expose for console tinkering under userscript managers
            unsafeWindow.GameplayBot = this;
        }
    },

    startLoop() {
        this.stopLoop();
        const rate = Math.max(250, this.settings.tickRate || 1000);
        this._loop = setInterval(() => this.tick(), rate);
    },

    stopLoop() {
        if (this._loop) {
            clearInterval(this._loop);
            this._loop = null;
        }
    },

    setRunning(on) {
        this.running = on;
        saveSetting('gameplaybot_running', on);
        const btn = document.getElementById('gameplaybot-run');
        if (btn) {
            btn.textContent = on ? '⏸' : '▶';
            btn.title = on ? 'Pause' : 'Resume';
            btn.classList.replace(on ? 'btn-success' : 'btn-secondary', on ? 'btn-secondary' : 'btn-success');
        }
        this.logAction(on ? 'Resumed' : 'Paused');
        if (!on) this.updateStatus(App.game ? App.game.gameState : -1, 'paused');
    },

    /* =========================================================== tick ==== */

    isGameReady() {
        return typeof App !== 'undefined'
            && App.game
            && App.game.quests && App.game.party && App.game.wallet && App.game.badgeCase
            && typeof player !== 'undefined'
            && player.region !== undefined
            && App.game.gameState !== undefined;
    },

    tick() {
        try {
            if (!this.isGameReady()) return;
            this.refreshState();
            this.ensureDependencies(false);
            this.tickCount++;

            // One-time bridge proof: init() can run before the Log Book
            // module exists, and a silent failure there looked exactly
            // like "the bot never logged". The first ready tick writes a
            // visible "bot is here" entry, so every session leaves
            // evidence in OTHER even if nothing else ever happens.
            if (!this.logbookMarkerAt && App.game && App.game.logbook) {
                this.logbookMarkerAt = Date.now();
                this.logAction(`Gameplay Bot v${GAMEPLAYBOT_VERSION} online — its decisions stream into this Log Book (filter: OTHER)`);
            }

            const gs = this.c.gameState;

            if (!this.running) { this.updateStatus(gs, 'paused'); return; }
            if (gs === GameConstants.GameState.paused) { this.updateStatus(gs, 'paused'); return; }

            // Progress watchdog: a fingerprint of everything observable that
            // moves during normal play (state, location, wallet). An
            // actionable goal that leaves it unchanged for a minute is
            // probably wedged — say so on the overlay instead of spinning
            // silently. Any change resets the clock.
            const fp = `${gs}|${this.c.town}|${this.c.route}|${this.c.tokens}|${this.c.money}|${this.c.questPoints}`;
            if (fp !== this.lastFingerprint) {
                this.lastFingerprint = fp;
                this.lastProgressAt = Date.now();
            }
            this.noProgressFor = Math.round((Date.now() - (this.lastProgressAt || Date.now())) / 1000);
            if (this.noProgressFor === 60 && this.goal) {
                this.logAction(`No observable progress for 60s (goal: ${this.goal.type}, state: ${gs}, town: ${this.c.town})`);
            }

            // Temporary battles: just make sure they get clicked (Enhanced Auto Clicker
            // handles the rest). Frontier/Safari are managed by their own scripts.
            if (gs === GameConstants.GameState.temporaryBattle) {
                this.setAutoClick(true);
                this.updateStatus(gs, 'temporary battle');
                return;
            }
            if (gs === GameConstants.GameState.battleFrontier || gs === GameConstants.GameState.safari) {
                // The activity scripts run these states themselves; without
                // one enabled, best-effort: keep EAC clicking so the run
                // still moves instead of stalling on the bot's return.
                const actScript = gs === GameConstants.GameState.battleFrontier ? 'autobattlefrontier' : 'autosafarizone';
                if (localStorage.getItem(actScript) !== 'true') this.setAutoClick(true);
                this.updateStatus(gs, 'activity');
                return;
            }

            this.trackGym(gs);
            this.trackDungeon(gs);
            this.trackTempBattle(gs);

            if (this.settings.doShopping) this.maybeShop();

            // Quest list lifecycle: claim completed quests (the QP income
            // the dex supply passes spend), begin workable ones into free
            // slots, refresh a dead list. Runs BEFORE the supply passes so
            // freshly claimed quest points are spendable this same tick.
            this.questListPass();

            // Oak Item equipping: an item only gains uses (and EXP) while
            // EQUIPPED — equip every unlocked item as slots free up (the
            // active quests' items first), and level what's equipped.
            // Runs right after the quest lifecycle so a freshly begun oak
            // quest equips its item this same tick.
            this.oakItemPass();

            // Mine pipeline: self-heal the Enhanced Auto Mine loop (its
            // toggle is read at script LOAD time — a bot-written toggle
            // lands after that) and report why the mine is idle.
            this.minePass();

            // Farm decisions: the planted berry follows the active harvest
            // quests, affordable plots get unlocked, wanderers get caught.
            // Time-based machinery — runs every tick regardless of the
            // blimp's readiness or the current goal.
            this.farmPass();

            // Pokédex supply passes: keep the hatchery stocked with eggs and
            // fire available evolution stones while the regional dex is
            // incomplete. Time-based machinery — runs every tick regardless
            // of the blimp's readiness or the current goal.
            this.dexSupplyPass();

            this.maintainGoal(gs);
            this.executeGoal(gs);

            this.updateStatus(gs, this.goal ? this.goal.type : 'idle');
        } catch (e) {
            this.logError(e, 'tick');
        }
    },

    refreshState() {
        const wallet = App.game.wallet;
        const Currency = GameConstants.Currency;
        this.c = {
            gameState: App.game.gameState,
            region: player.region,
            route: player.route,
            town: (player.town && player.town.name) || null,
            highestRegion: (typeof player.highestRegion === 'function') ? player.highestRegion() : player.region,
            clickAttack: App.game.party.calculateClickAttack(true),
            badges: App.game.badgeCase.badgeCount(),
            money: wallet.currencies[Currency.money](),
            questPoints: wallet.currencies[Currency.questPoint](),
            tokens: wallet.currencies[Currency.dungeonToken](),
            balls: this.getBallCount(GameConstants.Pokeball.Pokeball),
            quests: App.game.quests.currentQuests() || [],
            hasParty: App.game.party.activePartyPokemon.length > 0,
            guidesHired: !!(typeof DungeonGuides !== 'undefined' && DungeonGuides.hired()),
            questLine: null,
            questText: null,
        };
        this.readActiveQuestLine();
    },

    // Reads the first active quest line for the status display.
    readActiveQuestLine() {
        try {
            const lines = (App.game.quests.questLines && App.game.quests.questLines()) || [];
            for (const ql of lines) {
                if (!this.isActiveQuestLine(ql)) continue;
                this.c.questLine = (ql.displayName ? ql.displayName() : ql.name) || null;
                const q = ql.curQuestObject();
                if (q) {
                    let text = '';
                    try { text = q.customDescription || q.defaultDescription || q.constructor.name || ''; } catch (e) { /* ignore */ }
                    this.c.questText = text.length > 70 ? `${text.slice(0, 70)}…` : text;
                }
                break;
            }
        } catch (e) { /* ignore */ }
    },

    // A quest line is "active" when its state is started/suspended or — as a
    // defensive fallback that does not depend on the state enum resolving —
    // when its current quest object is a real, in-progress quest.
    isActiveQuestLine(ql) {
        if (!ql || typeof ql.curQuest !== 'function') return false;
        let cur = 0, total = 0;
        try { cur = ql.curQuest(); total = ql.totalQuests; } catch (e) { return false; }
        if (cur >= total) return false;
        let st;
        try { st = ql.state(); } catch (e) { st = null; }
        const started = (typeof QuestLineState !== 'undefined' && QuestLineState.started !== undefined)
            ? QuestLineState.started : 1;
        const suspended = (typeof QuestLineState !== 'undefined' && QuestLineState.suspended !== undefined)
            ? QuestLineState.suspended : 3;
        if (st === started || st === suspended) return true;
        try {
            const q = ql.curQuestObject();
            return !!(q && typeof q.inProgress === 'function' && q.inProgress());
        } catch (e) { return false; }
    },

    /* ================================================== dependencies ==== */

    get EC() {
        return (typeof EnhancedAutoClicker !== 'undefined') ? EnhancedAutoClicker : null;
    },

    ensureDependencies(force) {
        const now = Date.now();
        if (!force && now < this.depsRetryAt) return;
        this.depsRetryAt = now + 30000;

        let needsRestart = false;
        const deps = {};

        // Enhanced Auto Clicker — hard dependency (auto-clicking / auto-dungeon)
        const eacEnabled = localStorage.getItem('enhancedautoclicker') === 'true';
        const eacLoaded = this.EC !== null;
        deps.enhancedautoclicker = eacLoaded;
        if (!eacEnabled) {
            localStorage.setItem('enhancedautoclicker', 'true');
            needsRestart = true;
        } else if (!eacLoaded) {
            // Enabled but not present this session -> was turned on after launch
            needsRestart = true;
        }

        // Auto Quest Completer — soft dependency (quest list management)
        const aqcEnabled = localStorage.getItem('autoquestcompleter') === 'true';
        deps.autoquestcompleter = aqcEnabled;
        if (!aqcEnabled) {
            localStorage.setItem('autoquestcompleter', 'true');
            needsRestart = true;
        }
        // AQC's internal auto-toggle follows the bot's doQuests master
        // switch — synced ONCE per session (manual AQC button changes
        // survive until the next restart, the same contract as the
        // activity toggles). AQC reads it at init, so the change lands on
        // the next restart; the bot's own questListPass manages the list
        // in the meantime, with or without AQC.
        if (!this.activityApplied['autoquestcompleter']) {
            this.activityApplied['autoquestcompleter'] = true;
            const want = this.settings.doQuests ? 'true' : 'false';
            if (localStorage.getItem('autoQuestEnabled') !== want) {
                localStorage.setItem('autoQuestEnabled', want);
                needsRestart = true;
            }
        }

        // Activity scripts (P2) — the bot's settings are the master
        // switches. Flag changes and toggle syncs apply on the next
        // restart (scripts read their state at init).
        for (const act of GAMEPLAYBOT_ACTIVITIES) {
            const on = !!this.settings[act.key];
            const enabled = localStorage.getItem(act.script) === 'true';
            deps[act.script] = on;
            if (on !== enabled) {
                localStorage.setItem(act.script, String(on));
                needsRestart = true;
            }
            // Enabled but not injected this session (flag set after the
            // desktop processed the file, or toggled via the desktop's
            // Scripts settings) -> the restart picks it up. Same pattern
            // as EAC's "enabled but not present" branch.
            if (App.isUsingClient && enabled && !this.activityLoaded(act.script)) {
                needsRestart = true;
            }
            // Force the script's own automation switches ONCE per session
            // so the loops actually run; afterwards the user's manual
            // button changes win until the next restart.
            if (on && !this.activityApplied[act.script]) {
                this.activityApplied[act.script] = true;
                let wrote = false;
                for (const [k, v] of act.toggles || []) {
                    if (localStorage.getItem(k) !== String(v)) { localStorage.setItem(k, String(v)); wrote = true; }
                }
                for (const [k, v] of act.defaults || []) {
                    if (localStorage.getItem(k) == null) { localStorage.setItem(k, String(v)); wrote = true; }
                }
                if (wrote) needsRestart = true;
            }
        }

        // One-shot cleanup (v0.5.1): v0.5.0 briefly enabled Omega Protein
        // Gains as an activity; the user removed it from the bot. Turn it
        // off once — a persistent marker means the bot never touches that
        // script again, so a manual enable in the desktop app sticks.
        if (!localStorage.getItem('gameplaybot_omegaproteingains_off')) {
            localStorage.setItem('gameplaybot_omegaproteingains_off', 'true');
            if (localStorage.getItem('omegaproteingains') === 'true') {
                localStorage.setItem('omegaproteingains', 'false');
                needsRestart = true;
                this.logAction('Disabled Omega Protein Gains (removed from the bot)');
            }
        }

        this.deps = deps;

        if (needsRestart && !this.restartPending) {
            this.restartPending = true;
            this.notify('warning', 'Gameplay Bot',
                'Enabled a missing dependency script. <b>Restart the app</b> to activate it ' +
                '(the bot works in a limited mode until then).');
        }
    },

    // Was an activity script actually injected this session? The desktop
    // app registers every loadEpheniaScript script in epheniaScriptInitializers;
    // autobattlefrontier skips that loader (it inits on document.ready),
    // so probe its DOM artifact instead. A flag without a loaded script
    // means the desktop processed the file before the flag was set —
    // the next restart picks it up.
    activityLoaded(script) {
        if (script === 'autobattlefrontier') {
            return document.getElementById('battle-front-cont') !== null;
        }
        const windowObject = !App.isUsingClient && typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        const inits = windowObject.epheniaScriptInitializers;
        return !!(inits && inits[script] !== undefined);
    },

    // Mine pipeline: self-heal + diagnostics. Enhanced Auto Mine reads
    // autoMineState when the script LOADS, and its 1s mining interval
    // starts only if the state is true then — or when its button is
    // clicked. The bot's toggle sync writes 'true' on a later tick, so
    // in the session that writes it the running loop is stale until a
    // restart; the restart notice is the slow cure, this pass the fast
    // one: click the script's own button when it disagrees with the
    // bot's setting. A manual OFF still wins — the script writes its
    // own toggles to storage on every click, so storage 'false' means
    // the user chose it. Otherwise say WHY the mine is idle: no kit,
    // script not injected, no button, paused, discovering a layer, or
    // the layer count while running.
    minePass() {
        if (!this.settings.doMine) { this.setMineDiag(null); return; }
        // Mine-type toggle: the selector in the mine modal (autoSearchMineType,
        // saved with the game) decides what the next mine is — the auto-mine
        // loop generates with it. The specific types (Treasure Trove, Ancient
        // Excavation, ...) take the full discovery timer (15 min at Underground
        // level 0); CHAOS CAVERN (Random) is the instant one: after any
        // non-Random mine it discovers at 0, and after a COMPLETED Random mine
        // its pro-rata timer is 0 too (a completed mine has no unmined reward
        // tiles — items are found only when every tile is dug out). So a
        // continuously running Chaos Cavern loop never waits for discovery.
        // Point the selector at it ONCE per session — a manual card click
        // afterwards still wins until the next session (the toggle contract).
        // Chaos Cavern still yields fossils (everything but MegaStones/
        // Specials), so the fossil pipeline loses nothing.
        if (!this.mineTypeApplied) {
            this.mineTypeApplied = true;
            try {
                const ug = App.game.underground;
                const randomType = (typeof MineType !== 'undefined' && MineType.Random !== undefined)
                    ? MineType.Random : 0;
                if (ug.autoSearchMineType !== randomType) {
                    ug.autoSearchMineType = randomType;
                    this.logAction('Mine: switched the mine selector to Chaos Cavern — instant discovery for the auto-mine loop');
                }
            } catch (e) { this.logError(e, 'minePass'); }
        }
        let diag;
        let hasKit = false;
        try { hasKit = App.game.keyItems.hasKeyItem(KeyItemType.Explorer_kit); } catch (e) { /* ignore */ }
        if (!hasKit) {
            diag = 'idle — waiting for the Explorer Kit';
        } else if (!this.activityLoaded('enhancedautomine')) {
            diag = 'idle — script not injected (restart)';
        } else {
            const mineBtn = document.getElementById('auto-mine-start');
            const sellBtn = document.getElementById('auto-sell-treasure');
            if (!mineBtn) {
                diag = 'idle — no Auto Mine button in the mine modal';
            } else {
                const isOn = (el) => (el.textContent || '').indexOf('[ON]') >= 0;
                if (!isOn(mineBtn) && localStorage.getItem('autoMineState') === 'true') {
                    // Stale loop: the bot's sync wrote 'true' after the
                    // script loaded. The button handler flips the state
                    // and starts the interval — no restart needed.
                    try {
                        mineBtn.click();
                        this.logAction('Started Auto Mine — clicked the script button to sync it with the bot setting');
                    } catch (e) { this.logError(e, 'minePass'); }
                }
                if (sellBtn && localStorage.getItem('autoSellTreasure') === 'true' && !isOn(sellBtn)) {
                    try { sellBtn.click(); } catch (e) { /* ignore */ }
                }
                if (!isOn(mineBtn)) {
                    diag = 'paused — script OFF (manual off wins until restart)';
                } else {
                    let layers = -1;
                    try { layers = App.game.statistics.undergroundLayersMined(); } catch (e) { /* ignore */ }
                    let disc = 0;
                    let typeName = '';
                    try {
                        const ug = App.game.underground;
                        const m = ug.mine;
                        disc = m ? m.timeUntilDiscovery : 0;
                        typeName = (UndergroundController.getMineConfig(ug.autoSearchMineType).displayName) || '';
                    } catch (e) { /* ignore */ }
                    // Tool use counts prove the whole rotation is alive
                    // (chisel/hammer/bomb) — "running" alone can't show
                    // a mine that stopped swinging tools.
                    let toolLine = '';
                    try {
                        const used = App.game.statistics.undergroundToolsUsed;
                        toolLine = ` · ${used[0]()}C/${used[1]()}H/${used[2]()}B`;
                    } catch (e) { /* ignore */ }
                    // timeUntilDiscovery ticks in SECONDS (Game.update
                    // passes TICK_TIME / SECOND).
                    diag = disc > 0
                        ? `discovering a layer${typeName ? ` (${typeName})` : ''} — ${Math.max(1, Math.ceil(disc / 60))}m left`
                        : `running — ${layers < 0 ? '?' : layers} layer${layers === 1 ? '' : 's'} mined${typeName ? ` (${typeName})` : ''}${toolLine}`;
                }
            }
        }
        this.setMineDiag(diag);
    },

    // Overlay state + a Log Book entry when the mine state CHANGES
    // (throttled like the dex hold note — a persistent constraint
    // should not spam the stream).
    setMineDiag(diag) {
        this.mineDiag = diag;
        if (diag === this.lastMineDiag) return;
        this.lastMineDiag = diag;
        const now = Date.now();
        if (!this.lastMineDiagAt || now - this.lastMineDiagAt >= 5 * GameConstants.MINUTE) {
            this.lastMineDiagAt = now;
            this.logAction(`Mine: ${diag}`);
        }
    },

    /* ====================================================== farming ====== */

    // The farm's decision pass (v0.9.0). SAF stays the arms (plant /
    // harvest every second — the bot syncs those toggles); the bot decides
    // WHAT the farm works on:
    //   1. Berry selection follows the active HarvestBerriesQuest — the
    //      soonest-to-finish quest wins (it frees a quest slot), tie → the
    //      quest with the most work left; no quest → Cheri, the best-rate
    //      berry (≈0.167 FP/s and the cheapest plot unlocks). The choice
    //      is written to FarmController.selectedBerry (SAF reads it every
    //      tick) AND to autoPlantSelected (SAF's load-time source), so it
    //      survives a restart.
    //   2. Every affordable plot is unlocked, cheapest Farm Point cost
    //      first — 1 → 25 plots is the farm's biggest lever. The berry
    //      stock spent on plots never hurts a quest: harvest quests count
    //      CUMULATIVE harvests, not inventory.
    //   3. Wanderers on ripe plots are caught — free Farm Points, dungeon
    //      tokens, EVs and dex entries; a shiny plants a Starf. The
    //      rotation ball stock covers the throws.
    // Mulch and farmhands are deliberately deferred (P3 backlog).
    farmPass() {
        if (!this.settings.doFarm) { this.setFarmDiag(null); return; }
        const farming = App.game.farming;
        if (!farming || !farming.canAccess()) {
            this.setFarmDiag('locked — needs the Wailmer Pail (clear Route 6)');
            return;
        }
        const plots = farming.plotList || [];

        // 1. Berry selection -------------------------------------------------
        let desired = 0; // Cheri — the default berry
        let questNote = null;
        try {
            const candidates = (this.c.quests || []).slice();
            // The active quest line's CURRENT quest counts too — its harvest
            // steps (e.g. "Harvest 129 Oran Berries") live outside the
            // random list, and a line asking for Oran needs Oran planted
            // just like a list quest does.
            try {
                const lines = (App.game.quests.questLines && App.game.quests.questLines()) || [];
                for (const ql of lines) {
                    if (!this.isActiveQuestLine(ql)) continue;
                    const q = ql.curQuestObject();
                    if (q) candidates.push(q);
                    break;
                }
            } catch (e) { /* ignore */ }
            let bestQ = null;
            let bestRatio = -1;
            let bestRemaining = -1;
            for (const q of candidates) {
                if (!q || q.constructor.name !== 'HarvestBerriesQuest') continue;
                if (typeof q.inProgress !== 'function' || !q.inProgress()) continue;
                // Cumulative-progress pattern (same as buyQuestBalls):
                // done = focus() - initial(); initial is set when the
                // quest begins.
                const init = q.initial ? q.initial() : null;
                const done = init === null ? 0 : Math.max(0, (q.focus ? q.focus() : 0) - init);
                const remaining = Math.max(0, (q.amount || 0) - done);
                const ratio = q.amount > 0 ? done / q.amount : 1;
                if (ratio > bestRatio || (ratio === bestRatio && remaining > bestRemaining)) {
                    bestQ = q; bestRatio = ratio; bestRemaining = remaining;
                }
            }
            if (bestQ && bestQ.berryType !== undefined) {
                desired = bestQ.berryType;
                questNote = this.berryName(desired);
            }
        } catch (e) { this.logError(e, 'farmPass:berry'); }
        try {
            if (FarmController.selectedBerry() !== desired) {
                FarmController.selectedBerry(desired);
                localStorage.setItem('autoPlantSelected', String(desired));
                this.logAction(questNote
                    ? `Farm: harvest quest active — planting ${questNote}`
                    : `Farm: no harvest quest — planting ${this.berryName(desired)}`);
            }
        } catch (e) { this.logError(e, 'farmPass:berry'); }

        // 2. Plot unlocking ---------------------------------------------------
        try {
            const affordable = [];
            for (let i = 0; i < plots.length; i++) {
                try {
                    if (plots[i].isUnlocked || !farming.canBuyPlot(i)) continue;
                    affordable.push(i);
                } catch (e) { /* per-plot */ }
            }
            affordable.sort((a, b) => farming.plotFPCost(a) - farming.plotFPCost(b));
            for (const i of affordable) {
                try {
                    if (!farming.canBuyPlot(i)) continue; // the wallet moved on
                    const fp = farming.plotFPCost(i);
                    const bc = farming.plotBerryCost(i);
                    farming.unlockPlot(i);
                    this.logAction(`Farm: unlocked plot ${i + 1}/${plots.length} — ${this.fmt(fp)} FP + ${bc.amount} ${this.berryName(bc.type)}`);
                } catch (e) { /* per-plot */ }
            }
        } catch (e) { this.logError(e, 'farmPass:plots'); }

        // 3. Wanderer catching ------------------------------------------------
        let wandering = 0;
        try {
            for (const plot of plots) {
                try {
                    if (!plot.wanderer || plot.wanderer.fleeing()) continue;
                    wandering++;
                    if (!plot.canCatchWanderer()) continue; // already being caught
                    const w = plot.wanderer;
                    let isNew = false;
                    try { isNew = !App.game.party.alreadyCaughtPokemonByName(w.name); } catch (e) { /* ignore */ }
                    // Shiny and first-catch-of-species are worth a log line;
                    // routine duplicates stay silent (the game logs escapes).
                    if (w.shiny || isNew) {
                        this.logAction(`Farm: ${w.shiny ? 'shiny ' : ''}wanderer ${w.name} — throwing a ball`);
                    }
                    farming.handleWanderer(plot);
                } catch (e) { /* per-plot */ }
            }
        } catch (e) { this.logError(e, 'farmPass:wanderers'); }

        // 4. Diagnostic --------------------------------------------------------
        let unlocked = 0;
        let fp = 0;
        let idle = false;
        let selName = '?';
        try {
            unlocked = plots.filter((p) => p.isUnlocked).length;
            fp = App.game.wallet.currencies[GameConstants.Currency.farmPoint]();
            const sel = FarmController.selectedBerry();
            selName = this.berryName(sel);
            const stock = farming.berryInventory[sel] ? farming.berryInventory[sel]() : 0;
            idle = stock <= 0 && plots.every((p) => !p.isUnlocked || p.isEmpty());
        } catch (e) { /* ignore */ }
        let diag = `${unlocked}/${plots.length} plots · planting ${selName}`;
        if (fp) diag += ` · ${this.fmt(fp)} FP`;
        if (wandering > 0) diag += ` · ${wandering} wanderer${wandering === 1 ? '' : 's'}`;
        if (idle) diag += ' · idle — no berries (route battles drop them)';
        this.setFarmDiag(diag);
    },

    // BerryType name with a fallback (the enum is a bundle global, but a
    // defensive read keeps a missing global from killing the pass).
    berryName(berry) {
        try {
            if (typeof BerryType !== 'undefined' && BerryType[berry] !== undefined) {
                return BerryType[berry];
            }
        } catch (e) { /* ignore */ }
        return `Berry #${berry}`;
    },

    // Overlay state + a Log Book entry when the farm diagnostic CHANGES
    // (throttled like the mine's — a persistent state should not spam
    // the stream).
    setFarmDiag(diag) {
        this.farmDiag = diag;
        if (diag === this.lastFarmDiag) return;
        this.lastFarmDiag = diag;
        const now = Date.now();
        if (!this.lastFarmDiagAt || now - this.lastFarmDiagAt >= 5 * GameConstants.MINUTE) {
            this.lastFarmDiagAt = now;
            this.logAction(`Farm: ${diag}`);
        }
    },

    /* ================================================ goal engine ======== */

    maintainGoal(gs) {
        try {
            this.goal = this.computeGoal(gs);
        } catch (e) {
            this.logError(e, 'computeGoal');
            // keep the previous goal on error — but surface the failure so a
            // frozen goal is visible in the overlay instead of looking like
            // a deliberate choice.
            this.lastComputeError = (e && e.message) ? String(e.message) : String(e);
            this.lastComputeErrorAt = Date.now();
        }
        // Goal-change stream: every decision change also lands in the Log
        // Book (deduped, throttled to one entry per 15s) so the bot's
        // reasoning is reviewable even during quiet stretches with no
        // headline event — the "why did it do that / why is it silent"
        // answer lives here, not in a panel that empties on restart.
        try {
            // 'wait' goals are not decisions — skipping them keeps the
            // stream to real choices and stops cooldown flapping from
            // filling the Log Book every throttle window.
            const key = this.goalKey(this.goal);
            if (this.goal && this.goal.type !== 'wait' && key !== this.lastGoalKey) {
                const now = Date.now();
                if (!this.lastGoalLogAt || now - this.lastGoalLogAt >= 15 * GameConstants.SECOND) {
                    this.lastGoalLogAt = now;
                    this.lastGoalKey = key;
                    this.logAction(`Goal → ${this.describeGoal()}`);
                }
            }
        } catch (e) { /* never let logging break decisions */ }
    },

    // Stable identity of a goal for the change stream: type plus whatever
    // identifies the target. Plain fields only — goal objects embed game
    // objects (gym/battle) that must not be serialized.
    goalKey(g) {
        if (!g) return 'none';
        const target = g.gym ? `gym:${g.gym.town || g.gym.leaderName || '?'}`
            : g.dungeon ? `dun:${g.dungeon}${g.via ? `:${g.via}` : ''}`
            : g.route ? `route:${g.route}${g.via ? `:${g.via}` : ''}`
            : g.battle ? `battle:${g.battle.name}`
            : g.town ? `npc:${g.town}`
            : g.reason || '';
        return `${g.type}|${target}`;
    },

    computeGoal(gs) {
        const now = Date.now();

        // --- States already in progress: hold the course ---
        if (gs === GameConstants.GameState.gym) {
            if (this.pendingGym) return { type: 'gym', gym: this.pendingGym.gym };
            // A gym-repeat session keeps its goal identity while the run
            // loops (EAC re-enters between wins, so the state never leaves
            // 'gym') — the overlay and Log Book show what's actually
            // happening instead of a bare "waiting".
            if (this.gymRepeatActive && this.gymRepeatGym) return { type: 'gymRepeat', gym: this.gymRepeatGym };
            return { type: 'wait', reason: 'gym' };
        }
        if (gs === GameConstants.GameState.dungeon) {
            return { type: 'dungeon', dungeon: this.activeDungeonName };
        }
        // A dungeon start that is still pending (run flagged, game state not
        // in the dungeon yet): HOLD in the dungeon town so EAC can
        // initialize — moving off to a route would cancel the start.
        if (this.dungeonRunActive && !this.dungeonEntered
            && now < this.dungeonStartedAt + 15 * GameConstants.SECOND) {
            return { type: 'dungeon', dungeon: this.activeDungeonName, via: 'starting' };
        }

        // --- Nothing to battle with yet ---
        if (!this.c.hasParty) {
            return { type: 'wait', reason: 'no party / pick a starter' };
        }

        // 0. Trainer battles (rivals etc.). Some expire once a badge is
        //    earned (e.g. the rival's first battle needs 0 badges), so they
        //    outrank both the quest line and gym challenges. A trainer in
        //    ANOTHER region waits behind the Pokédex gate.
        if (this.settings.doTempBattles) {
            const tb = this.findTemporaryBattle();
            if (tb && !this.dexDefersGoal({ type: 'tempBattle', battle: tb })) return { type: 'tempBattle', battle: tb };
        }

        // 0.25 Expiring trainer battles: an unbeaten trainer battle that
        //    locks forever when its `less` badge requirement flips (Gary:
        //    0 Boulder badges) gets its unlock route ground first — the
        //    battle is lost permanently once that badge is earned, and a
        //    fresh save starts with 0 Route 22 kills.
        if (this.settings.doTempBattles) {
            const risk = this.findAtRiskTempBattle();
            if (risk && !this.dexDefersGoal({ type: 'route', route: risk.route, region: risk.region })) {
                return { type: 'route', route: risk.route, region: risk.region, via: 'trainer-save', questLine: `Save ${risk.label}` };
            }
        }

        // 0.5 The main quest line: act on the active quest line's current
        //    quest (route grinding, gym, dungeon, talking to NPCs, capturing
        //    a specific Pokémon). Passive steps (catching, money, mining, ...)
        //    fall through to the goals below. Cross-region quest steps wait
        //    behind the Pokédex gate.
        if (this.settings.doQuests) {
            const qlg = this.questLineGoal();
            if (qlg && !this.dexDefersGoal(qlg)) {
                // GROUNDED + WORKABLE QUEST: a quest-line goal that is ONLY
                // a party-growth grind (prep for a trainer battle the party
                // can't win yet) yields to the quest list — the quests earn
                // QP (the grounded pipeline's bottleneck) and their route
                // kills grow the party toward the same battle just as well.
                // (The Blue 5 wedge: the line's real step was an unbeatable
                // rival while the overlay said "chain null" and the bot
                // silently ground the default route.) The prep grind
                // resumes the moment the quests run dry.
                if (qlg.prepFor && this.dexBlocksCross() && this.dexSourcePending(this.dexStatus())) {
                    const qg = this.questListGoal();
                    if (qg && !this.dexDefersGoal(qg)) qlg = null;
                }
                if (qlg) return qlg;
            }
        }

        // 0.75 Gym prep: the next badge gym may be locked behind route
        //    kills that bestRoute() would never visit, on routes that are
        //    themselves still locked (Route 4 needs Route 3 kills and a
        //    Mt. Moon clear before Misty's Route 4 kills can exist). Walk
        //    the whole unlock chain so gym progression never drifts onto
        //    recurring quests. THE Pokédex gate's biggest bypass: after
        //    the Champion the next gym is Falkner (JOHTO), and this
        //    priority outranks travel — without the deferral the travel
        //    branch never runs again and the dex check dies here.
        if (this.settings.doGyms) {
            const prep = this.findGymPrepRoute();
            if (prep) {
                if (this.dexDefersGoal(prep)) {
                    const dex = this.dexStatus();
                    this.prepDiag = `gym chain leads to ${this.regionName(this.goalRegion(prep))} — dex ${dex.caught}/${dex.total}, hunting at home`;
                } else {
                    return prep;
                }
            }
        }

        // 1. Progression: next unbadged, unlocked, beatable gym
        if (this.settings.doGyms) {
            const gym = this.findNextGym();
            if (gym && this.isGymBeatable(gym) && now >= (this.gymCooldown[gym.town] || 0)
                && !this.dexDefersGoal({ type: 'gym', gym })) {
                return { type: 'gym', gym };
            }
        }

        // 2. Region travel — gated by the GAME and by the Pokédex rule.
        // The 'Require Complete Pokédex' challenge is optional and the
        // migration prompt can disable it FOR GOOD, after which
        // ableToTravel() ignores the dex entirely — checking the dex only
        // when travel was already blocked let the bot blimp away with gaps
        // (the Johto-early bug). The Pokédex rule (in-game challenge OR
        // the pokedexFirst setting) now blocks travel BEFORE it happens:
        // hunt missing natives while the dex is incomplete, travel only
        // when the game allows it AND no hunt is pending.
        if (this.settings.doTravel && now >= this.travelCooldownUntil) {
            try {
                const dex = this.dexStatus();
                const dexBlocks = (dex.active || this.settings.pokedexFirst) && !dex.complete;
                const hunt = (dexBlocks && this.travelOtherwiseReady()) ? this.dexHuntGoal(dex) : null;
                // Hold the blimp while any miss still has a WORKABLE source —
                // a route/dungeon/source hunt goal, or a soft source that
                // resolves with time (incubating eggs, an in-party prevolution
                // awaiting its level/stone, a breeding adult, a fossil the
                // hatchery will revive). Only a complete dex — or misses with
                // no source at all (event/gift) — lets the bot travel.
                const pending = dexBlocks && this.dexSourcePending(dex);
                if (MapHelper.ableToTravel() && !hunt && !pending) return { type: 'travel' };
                if (hunt) {
                    // GROUNDED + WORKABLE QUEST -> the quest wins. The
                    // grounded bot is waiting on QP for stones/eggs (the
                    // pipeline bottleneck); a workable quest-list goal earns
                    // that QP now while catching its route's natives on the
                    // way. The hunt's slower targets — a rare dungeon native,
                    // a source-chain prevolution, a token farm — wait for the
                    // next quest-free tick. A DIRECT route catch (the native
                    // spawns on a route; every kill is a capture) is the most
                    // productive dex progress and keeps its priority.
                    const directCatch = hunt.type === 'route' && hunt.via === 'pokedex'
                        && !hunt.evoFor && !hunt.tokenFarm;
                    if (pending && !directCatch) {
                        const qg = this.questListGoal();
                        if (qg && !this.dexDefersGoal(qg)) hunt = null;   // let the quest list drive
                    }
                    if (hunt) return hunt;
                }
            } catch (e) { /* ignore */ }
        }

        // 3. Other active quests (random list: defeat/gym/dungeon/talk
        //    goals). Cross-region quest goals wait behind the Pokédex gate.
        if (this.settings.doQuests) {
            const qg = this.questListGoal();
            if (qg && !this.dexDefersGoal(qg)) return qg;
        }

        // 4. Optional dungeon — only with a PURPOSE and SURPLUS tokens:
        // the next chain dungeon's entry cost is reserved, and the run
        // must earn its keep (a first clear, or a native the dex is
        // still missing). Purposeless re-runs are skipped and the tokens
        // stay in the wallet — dungeons SPEND, catches EARN. A dungeon in
        // another region waits behind the Pokédex gate.
        if (this.settings.doDungeons && !this.dungeonRunActive && now >= this.dungeonCooldownUntil) {
            // While the dex pipeline is grounded (a miss still resolving on
            // eggs/stones/level-ups at home), route grinding beats dungeon
            // runs: a run SPENDS tokens and, being inside the den, pauses
            // the route kills and catches that feed the quest list's QP
            // income. The wallet saves for the chain dungeon instead —
            // "dungeons SPEND, catches EARN". The optional pass resumes the
            // moment the pipeline ungrounds. (The Raichu wedge: burning
            // tokens on Viridian Forest runs while a 2.5k-QP stone sat
            // unreachable behind a 70-QP wallet.)
            const pipelineGrounded = this.dexBlocksCross() && this.dexSourcePending(this.dexStatus());
            const d = pipelineGrounded ? null : this.findDungeon();
            if (d && !this.dexDefersGoal({ type: 'dungeon', dungeon: d })) {
                try {
                    if (DungeonRunner.canStartDungeon(dungeonList[d])) {
                        const reserve = this.nextChainDungeonReserve();
                        if (this.c.tokens - reserve >= dungeonList[d].tokenCost) {
                            const purpose = this.dungeonRunPurpose(d);
                            if (purpose) return { type: 'dungeon', dungeon: d, via: 'optional', purpose };
                        }
                    }
                } catch (e) { /* ignore */ }
            }
        }

        // 5. Gym repeats (post-Elite Four): the league is down and nothing
        // else needs the bot — repeat the region's best gym. EAC's auto-gym
        // pays the FULL money reward per win and charges nothing, and the
        // Clear Gym achievements (10/100/1000 clears) feed the region's
        // achievement pool: a permanent global multiplier on exp, money,
        // dungeon tokens and click attack for the rest of the run.
        if (this.settings.doGymRepeats) {
            const rg = this.gymRepeatGoal();
            if (rg) return rg;
        }

        // 6. Default: grind the best route — the gem quest's type route
        //    when a GainGemsQuest is active (v0.11.0), else the best.
        return { type: 'route', route: this.grindRoute(), region: this.c.region, via: 'grind' };
    },

    executeGoal(gs) {
        const goal = this.goal;
        if (!goal) return;

        switch (goal.type) {
            case 'wait':
                // Do nothing — another script or the player is handling this state.
                break;

            case 'gym': {
                const gym = goal.gym;
                if (gs === GameConstants.GameState.gym) {
                    this.setAutoClick(true);            // battle running: just click
                    break;
                }
                this.setAutoDungeon(false);
                this.setAutoGym(false);
                this.setAutoClick(true);
                const townName = this.gymAccessTown(gym);
                if (townName && !MapHelper.isTownCurrentLocation(townName)) {
                    MapHelper.moveToTown(townName);     // arrive first, challenge next tick
                } else {
                    this.challengeGym(gym);
                }
                break;
            }

            case 'gymRepeat': {
                const gym = goal.gym;
                if (gs === GameConstants.GameState.gym) {
                    // Session running: EAC clicks and re-enters between
                    // wins; just keep the autoclicker on. Target drift
                    // (selection would prefer another gym) is picked up at
                    // session end — mid-session retargeting would churn the
                    // run for a rare, slow-moving change.
                    this.setAutoClick(true);
                    break;
                }
                this.setAutoDungeon(false);
                this.setAutoGym(false);
                this.setAutoClick(true);
                const townName = this.gymAccessTown(gym);
                if (townName && !MapHelper.isTownCurrentLocation(townName)) {
                    MapHelper.moveToTown(townName);     // arrive first, arm next tick
                    break;
                }
                // EAC's auto-gym indexes the gyms in the CURRENT town's
                // content (autoGymSelect) — find the gym's slot there.
                const idx = this.gymSlotIndex(gym);
                if (idx === null) {
                    // Not in this town's content (shouldn't happen): pace
                    // it out instead of churning the goal every tick.
                    this.gymCooldown[gym.town] = Date.now() + 30 * GameConstants.SECOND;
                    break;
                }
                this.setAutoGymSelect(idx);
                this.gymRepeatActive = true;
                this.gymRepeatEntered = false;
                this.gymRepeatGym = gym;
                try { this.gymRepeatWinsAtStart = gym.clears(); } catch (e) { this.gymRepeatWinsAtStart = 0; }
                this.setAutoGym(true);
                this.logAction(`Repeating ${gym.leaderName}'s Gym (${this.gymRepeatWinsAtStart} clears) — feeding the ${this.regionName(this.c.region)} achievement pool`);
                break;
            }

            case 'dungeon': {
                const dName = goal.dungeon;
                if (!dName || !dungeonList[dName]) {
                    if (gs === GameConstants.GameState.dungeon) {
                        // The game is in a dungeon the bot is NOT tracking
                        // (manual entry, lost state after a restart, EAC
                        // self-start). Adopt it as the active run — or,
                        // when there is nothing to adopt, force the exit
                        // so the bot can never wedge in here.
                        let tn = null;
                        try { tn = player.town && player.town.dungeon && player.town.dungeon.name; } catch (e) { /* ignore */ }
                        if (tn && dungeonList[tn]) {
                            this.activeDungeonName = tn;
                            this.dungeonRunActive = true;
                            this.dungeonEntered = true;
                            this.dungeonStartedAt = Date.now();
                            this.dungeonRunSig = null;
                            this.dungeonRunMovedAt = Date.now();
                            try { this.dungeonClearsAtStart = App.game.statistics.dungeonsCleared[GameConstants.getDungeonIndex(tn)](); } catch (e) { this.dungeonClearsAtStart = 0; }
                            this.logAction(`Adopted untracked ${tn} run`);
                            this.setAutoClick(true);
                            break;
                        }
                        if (Date.now() >= (this.dungeonExitAt || 0)) {
                            this.dungeonExitAt = Date.now() + 5 * GameConstants.SECOND;
                            try {
                                DungeonRunner.returnToTown();
                                this.logAction('Left an untracked dungeon');
                            } catch (e) { this.logError(e, 'dungeonExit'); }
                        }
                        break;
                    }
                    this.goal = { type: 'route', route: this.bestRoute(), region: this.c.region };
                    break;
                }
                if (gs === GameConstants.GameState.dungeon) {
                    this.setAutoClick(true);
                    // Do NOT re-arm EAC's auto-dungeon during the forced-
                    // exit transition: the tick reads the game state once
                    // at the top, so right after a force-exit this branch
                    // still sees gs === dungeon — re-arming there would
                    // have EAC re-enter the den before the state leaves,
                    // and the run-end branch (fail counter → skip pacing)
                    // would never fire (the endless exit → re-enter loop).
                    // The marker's window outlives the transition; the
                    // retry pacing (dungeonRetryUntil) holds the re-entry.
                    if (Date.now() - (this.dungeonForceExitAt || 0) >= 15 * GameConstants.SECOND
                        && !this.c.guidesHired) this.setAutoDungeon(true);  // let EAC explore
                    break;
                }
                this.setAutoGym(false);
                this.setAutoClick(true);
                if (!MapHelper.isTownCurrentLocation(dName)) {
                    if (MapHelper.accessToTown(dName)) MapHelper.moveToTown(dName);
                } else {
                    if (Date.now() < (this.dungeonRetryUntil || 0)) break;   // pace a start that never took
                    if (!this.dungeonRunActive || this.activeDungeonName !== dName) {
                        // Flag the run ONCE. Re-flagging every tick used to
                        // reset dungeonStartedAt forever, so neither the
                        // 15s hold in computeGoal nor the never-started
                        // grace in trackDungeon could ever expire — the bot
                        // wedged in the dungeon town re-arming a start that
                        // never took (Rock Tunnel, Rocket Game Corner).
                        // Now: flag once, hold in computeGoal while EAC
                        // initializes, and let trackDungeon's grace decide.
                        this.startDungeonRun(dName);
                    }
                }
                break;
            }

            case 'tempBattle': {
                const b = goal.battle;
                if (gs === GameConstants.GameState.temporaryBattle) {
                    this.setAutoClick(true);            // battle running: just click
                    break;
                }
                this.setAutoDungeon(false);
                this.setAutoGym(false);
                this.setAutoClick(true);
                this.pendingTempBattle = b;
                this.tempBattleCooldown[b.name] = Date.now() + 90 * GameConstants.SECOND;
                try {
                    TemporaryBattleRunner.startBattle(b);
                    this.logAction(`Fighting ${this.battleLabel(b)}`);
                } catch (e) {
                    this.logError(e, 'tempBattle');
                    this.pendingTempBattle = null;
                }
                break;
            }

            case 'talkNPC': {
                this.setAutoClick(true);
                if (!MapHelper.isTownCurrentLocation(goal.town)) {
                    if (MapHelper.accessToTown(goal.town)) MapHelper.moveToTown(goal.town);
                } else {
                    try {
                        if (!goal.npc.talkedTo()) {
                            goal.npc.setTalkedTo();
                            this.logAction(`Talked to ${goal.npc.name || 'an NPC'}`);
                        }
                    } catch (e) {
                        this.logError(e, 'talkNPC');
                    }
                }
                break;
            }

            case 'travel': {
                this.setAutoClick(false);
                // Explain the blimp: which dex gate let it through, and
                // what was still missing when the decision was made.
                try {
                    const dex = this.dexStatus();
                    const gate = dex.active ? 'challenge' : (this.settings.pokedexFirst ? 'pokedexFirst' : 'none');
                    let reason;
                    if (dex.complete) reason = `dex ${dex.caught}/${dex.total} complete`;
                    else if (gate === 'none') reason = `dex ${dex.caught}/${dex.total}, gate off`;
                    else reason = `dex ${dex.caught}/${dex.total}, no route/dungeon for: ${dex.missing.slice(0, 5).join(', ')}${dex.missing.length > 5 ? '…' : ''}`;
                    this.logAction(`Blimp gate (${gate}): ${reason}`);
                    this.notify('info', 'Blimp gate', reason);
                } catch (e) { /* ignore */ }
                this.travel();
                break;
            }

            case 'route': {
                const route = goal.route;
                const region = goal.region;
                this.setAutoDungeon(false);
                this.setAutoGym(false);
                if (route && MapHelper.accessToRoute(route, region) && !MapHelper.isRouteCurrentLocation(route, region)) {
                    MapHelper.moveToRoute(route, region);
                }
                this.setAutoClick(true);
                break;
            }

            default:
                break;
        }
    },

    /* ================================================== goal helpers ==== */

    findNextGym() {
        let best = null;
        let bestIdx = Infinity;
        for (const townName in GymList) {
            const gym = GymList[townName];
            if (!gym || typeof gym.isUnlocked !== 'function' || !gym.isUnlocked()) continue;
            if (!this.gymAccessTown(gym)) continue;                           // unreachable for now
            if (App.game.badgeCase.hasBadge(gym.badgeReward)) continue;   // already earned
            let idx;
            try { idx = GameConstants.getGymIndex(gym.town); } catch (e) { idx = Infinity; }
            if (idx < bestIdx) { bestIdx = idx; best = gym; }
        }
        return best;
    },

    // Town the bot must stand in to challenge a gym. Ordinary gyms are
    // TownList entries, but the Elite Four and Champion Blue are content
    // of Indigo Plateau Kanto (gym.town = 'Elite Lorelei' etc. has no
    // TownList entry), so fall back to the gym's parent town (Town.ts
    // calls addParent on every content item).
    gymAccessTown(gym) {
        try {
            if (MapHelper.accessToTown(gym.town)) return gym.town;
            const parent = gym.parent;
            if (parent && MapHelper.accessToTown(parent.name)) return parent.name;
        } catch (e) { /* ignore */ }
        return null;
    },

    /* ------------------------------------------- gym repeats (post-E4) ==== */

    // Has the current region's Elite Four fallen? Gym repeats are held
    // until then: the league chain IS the progression, and repeats are
    // the post-league grind for the permanent achievement buff. Every
    // region's gym list carries its Elite (and Champion) entries, so
    // this generalizes per region; a region without Elite entries simply
    // never unlocks repeats.
    eliteFourDown() {
        try {
            const names = (GameConstants.RegionGyms && GameConstants.RegionGyms[this.c.region]) || [];
            let found = false;
            for (const name of names) {
                if (!name || name.indexOf('Elite') === -1) continue;
                found = true;
                const gym = GymList[name];
                if (!gym) return false;
                if (!App.game.badgeCase.hasBadge(gym.badgeReward)) return false;
            }
            return found;
        } catch (e) {
            this.logError(e, 'eliteFourDown');
            return false;
        }
    },

    // Pick the gym worth a repeat session: the best money-per-second
    // among the region's gyms whose Clear Gym achievements are still
    // incomplete (a fully-fed gym gives money but no more buff — the
    // route grind covers idle time instead). EAC's auto-gym pays the
    // FULL moneyReward per win and charges nothing, so value is the
    // reward divided by the estimated win time.
    gymRepeatGoal() {
        if (!this.eliteFourDown()) return null;
        const now = Date.now();
        let best = null;
        let bestScore = 0;
        try {
            const names = (GameConstants.RegionGyms && GameConstants.RegionGyms[this.c.region]) || [];
            for (const name of names) {
                const gym = GymList[name];
                if (!gym || typeof gym.isUnlocked !== 'function' || !gym.isUnlocked()) continue;
                if (!this.gymAccessTown(gym)) continue;                    // unreachable for now
                if (now < (this.gymCooldown[gym.town] || 0)) continue;     // lost here recently
                if (!this.isGymBeatable(gym)) continue;                     // too strong right now
                if (!this.gymFeedsAchievements(gym)) continue;              // pool exhausted
                const score = this.gymRepeatScore(gym);
                if (score > bestScore) { best = gym; bestScore = score; }
            }
        } catch (e) {
            this.logError(e, 'gymRepeatGoal');
        }
        return best ? { type: 'gymRepeat', gym: best } : null;
    },

    // Do this gym's repeat achievements still feed the region's pool?
    // Every gym carries three Clear Gym achievements (10/100/1000
    // clears, weights 1/2/3) toward its region's pool — Achievement-
    // Handler applies achievementBonus() as a PERMANENT global
    // multiplier on exp, money, dungeon tokens and click attack. Once
    // all three are done (1000 clears) the gym grants money only.
    // Secret achievements (bonus 0) don't count — e.g. Champion Blue's
    // 123,456-clear secret feeds nothing.
    gymFeedsAchievements(gym) {
        try {
            const idx = GameConstants.getGymIndex(gym.town);
            for (const a of (AchievementHandler.achievementList || [])) {
                const r = a.property;
                if (!(r instanceof ClearGymRequirement) || r.gymIndex !== idx) continue;
                if (a instanceof SecretAchievement) continue;
                if (!a.isCompleted()) return true;
            }
            return false;
        } catch (e) {
            this.logError(e, 'gymFeedsAchievements');
            return false;
        }
    },

    // Money per estimated win-second. Mirrors canWinTimedBattle's
    // capacity math: totalHP / (clickAttack × click multiplier ×
    // ticks-per-second), capped at the 30s gym timer (GYM_TIME).
    gymRepeatScore(gym) {
        try {
            const list = gym.getPokemonList();
            let totalHP = 0;
            for (const p of (list || [])) totalHP += (p.maxHealth || 0);
            const atk = Math.max(1, this.c.clickAttack || 0);
            const ec = this.EC;
            const mult = Math.max(1, (ec && ec.autoClickMultiplier) || 1);
            const tps = Math.max(1, (ec && ec.ticksPerSecond) || 10);
            const estSec = Math.max(1, Math.min((GameConstants.GYM_TIME || 30000) / 1000, totalHP / (atk * mult * tps)));
            return (gym.moneyReward || 0) / estSec;
        } catch (e) {
            this.logError(e, 'gymRepeatScore');
            return 0;
        }
    },

    // EAC's auto-gym indexes the gyms in the CURRENT town's content
    // (autoGymSelect → autoGym() picks gymList[min(select, len-1)]).
    // Find the gym's slot there; null when it isn't in this town.
    gymSlotIndex(gym) {
        try {
            const content = (player.town && player.town.content) || [];
            const gyms = content.filter((c) => c && c.constructor && c.constructor.name === 'Gym' && c.isUnlocked());
            const i = gyms.indexOf(gym);
            return i >= 0 ? i : null;
        } catch (e) {
            this.logError(e, 'gymSlotIndex');
            return null;
        }
    },

    setAutoGymSelect(idx) {
        const ec = this.EC;
        if (!ec) return;
        ec.autoGymSelect = idx;
        try { localStorage.setItem('autoGymSelect', idx); } catch (e) { /* ignore */ }
    },

    // Badge already earned? (small guard around the observable)
    hasBadge(badge) {
        try { return App.game.badgeCase.hasBadge(badge); } catch (e) { return false; }
    },

    // The next gym without a badge, in index order — locked or not.
    findUpcomingGym() {
        let best = null;
        let bestIdx = Infinity;
        for (const townName in GymList) {
            const gym = GymList[townName];
            if (!gym) continue;
            if (this.hasBadge(gym.badgeReward)) continue;           // already earned
            let idx;
            try { idx = GameConstants.getGymIndex(gym.town); } catch (e) { idx = Infinity; }
            if (idx < bestIdx) { bestIdx = idx; best = gym; }
        }
        return best;
    },

    // Gym prep: resolve the upcoming gym's unlock chain into an actionable
    // goal. The chain can be several links deep and mix gate types —
    // route kills, dungeon clears, trainer battles (Surge needs Blue 3,
    // which needs 10 Route 6 kills, which needs the Route 5 → 25 → 24
    // chain) and "one of many" alternatives — so walk the requirement
    // tree: unmet route kills on an accessible route → grind it; a
    // still-locked route/battle → recurse into ITS requirements; a
    // dungeon clear → run that dungeon when startable; a trainer battle
    // that is already unlocked → skip it (priority 0 challenges it once
    // winnable). `visited` guards the cyclic routes (13 ↔ 14 etc.).
    findGymPrepGoal(obj, depth, visited) {
        if (!obj || depth > 12) return null;
        if (!visited) visited = new Set();
        const key = obj.routeName ? `route:${obj.region}:${obj.number}`
            : obj.town ? `gym:${obj.town}`
            : obj.name ? `battle:${obj.name}` : null;
        if (key) {
            if (visited.has(key)) return null;
            visited.add(key);
        }
        for (const r of obj.requirements || []) {
            const goal = this.prepGoalFromRequirement(r, depth, visited);
            if (goal) return goal;
        }
        return null;
    },

    // One requirement of a gym/route/battle chain → an actionable goal,
    // or null when this particular gate needs no prep (completed, an
    // unknown type, or a trainer battle that priority 0 already covers).
    prepGoalFromRequirement(r, depth, visited) {
        if (!r || !r.constructor) return null;
        const cname = r.constructor.name;
        if (cname === 'RouteKillRequirement'
            && typeof r.isCompleted === 'function' && !r.isCompleted()) {
            if (MapHelper.accessToRoute(r.route, r.region)) {
                return { type: 'route', route: r.route, region: r.region };
            }
            let route = null;
            try { route = Routes.getRoute(r.region, r.route); } catch (e) { /* ignore */ }
            return this.findGymPrepGoal(route, depth + 1, visited);
        }
        if (cname === 'ClearDungeonRequirement'
            && typeof r.isCompleted === 'function' && !r.isCompleted()) {
            let dName = null;
            try { dName = GameConstants.RegionDungeons.flat()[r.dungeonIndex]; } catch (e) { /* ignore */ }
            return this.dungeonGoalFor(dName, depth, visited);
        }
        if (cname === 'TemporaryBattleRequirement') {
            const b = (typeof TemporaryBattleList !== 'undefined') ? TemporaryBattleList[r.battleName] : null;
            if (b && typeof b.isUnlocked === 'function' && !b.isUnlocked()) {
                return this.findGymPrepGoal(b, depth + 1, visited);
            }
            return null;   // unlocked → priority 0 challenges it when winnable
        }
        if (cname === 'OneFromManyRequirement' && Array.isArray(r.requirements)) {
            for (const sub of r.requirements) {
                const goal = this.prepGoalFromRequirement(sub, depth + 1, visited);
                if (goal) return goal;
            }
        }
        // Everything else needs no prep here: badges are either held or
        // earned by earlier gyms in index order, and quest-line gates
        // (Sabrina's Team Rocket step, Giovanni's Bill's Errand) are
        // followed quest-by-quest by the quest-line priority (0.5).
        return null;
    },

    findGymPrepRoute() {
        const gym = this.findUpcomingGym();
        if (!gym) { this.prepDiag = 'no upcoming gym'; return null; }
        let unlocked = false;
        try { unlocked = gym.isUnlocked(); } catch (e) { this.prepDiag = `${gym.leaderName}: isUnlocked threw`; return null; }
        let goal = null;
        if (!unlocked) {
            goal = this.findGymPrepGoal(gym, 0);
        } else if (!this.gymAccessTown(gym)) {
            // The gym itself is ready but the bot cannot REACH it — the
            // Elite Four and Champion Blue live in Indigo Plateau, itself
            // gated by Route 23 kills and a Victory Road clear. Walk the
            // access town's requirements instead.
            goal = this.findTownPrepGoal(gym, 0);
        }
        if (!goal) {
            // Explain the null on the status line: the chain hit a gate
            // the walker does not action (usually a token-blocked dungeon
            // with nothing startable to farm).
            this.prepDiag = `${gym.leaderName} ${unlocked ? 'unreachable' : 'locked'}: chain null${this.prepDiagExtra()}`;
            return null;
        }
        goal.via = 'gym-prep';
        if (goal.type === 'dungeon'
            && (this.dungeonRunActive || Date.now() < (this.chainRetryUntil || 0))) {
            // A run is in progress, or the last one just failed and is on
            // short retry pacing — grind a route (catches earn tokens)
            // instead of restarting every tick. The moment the dungeon is
            // affordable and the pacing window is over, prep runs it: no
            // minutes-long cooldowns between chain runs.
            const dName = goal.dungeon;
            const waitLeft = Math.max(0, Math.round(((this.chainRetryUntil || 0) - Date.now()) / 1000));
            let cost = 0;
            try { cost = dungeonList[dName].tokenCost; } catch (e) { /* ignore */ }
            goal = { type: 'route', route: this.bestRoute(), region: this.c.region, tokenFarm: true, chainDungeon: dName, chainCost: cost };
            goal.via = 'gym-prep';
            goal.questLine = `Unlock ${gym.leaderName}'s Gym`;
            this.prepDiag = `${gym.leaderName}: ${dName} gated (run ${this.dungeonRunActive ? 'on' : 'off'}, retry ${waitLeft}s) — grinding for tokens (${cost})`;
            return goal;
        }
        this.prepDiag = goal.tokenFarm
            ? `${gym.leaderName}: tokens ${this.c.tokens}/${goal.chainCost || '?'} for ${goal.chainDungeon || 'the chain dungeon'} — catching pays`
            : '';
        goal.questLine = `Unlock ${gym.leaderName}'s Gym`;
        return goal;
    },

    // One-line context appended to prep diagnostics: the gates that decide
    // whether any dungeon can start at all.
    prepDiagExtra() {
        let ticket = '?';
        try {
            ticket = App.game.keyItems.hasKeyItem(KeyItemType.Dungeon_ticket) ? 'yes' : 'NO';
        } catch (e) { /* ignore */ }
        let startable = 'none';
        try { startable = this.findStartableDungeon() || 'none'; } catch (e) { /* ignore */ }
        const cd = Math.max(0, Math.round((this.dungeonCooldownUntil - Date.now()) / 1000));
        return ` · ticket ${ticket} · tokens ${this.c.tokens} · startable ${startable} · cd ${cd}s`;
    },

    // Walk the requirements of the town(s) hosting a gym: gym.town when it
    // is a real TownList entry, else the parent town (Elite Lorelei etc.
    // are content of Indigo Plateau Kanto, whose gate is Route 23 kills +
    // a Victory Road clear).
    findTownPrepGoal(gym, depth, visited) {
        if (!visited) visited = new Set();
        const names = [];
        if (TownList[gym.town]) names.push(gym.town);
        try {
            const p = gym.parent;
            if (p && TownList[p.name] && names.indexOf(p.name) < 0) names.push(p.name);
        } catch (e) { /* ignore */ }
        for (const n of names) {
            const goal = this.prepGoalFromTownName(n, depth, visited);
            if (goal) return goal;
        }
        return null;
    },

    // Requirements of one named TownList entry -> an actionable goal, or
    // null. Shared by gym access towns and dungeon towns (a dungeon's
    // isUnlocked() is gated by its DungeonTown entry, so an unstartable
    // dungeon chain-walks the town's requirements too).
    prepGoalFromTownName(townName, depth, visited) {
        const town = TownList[townName];
        if (!town) return null;
        const key = `town:${townName}`;
        if (visited.has(key)) return null;
        visited.add(key);
        for (const r of town.requirements || []) {
            const goal = this.prepGoalFromRequirement(r, depth + 1, visited);
            if (goal) return goal;
        }
        return null;
    },

    // Gyms are timed battles (GYM_TIME) like trainer fights, not one-shot
    // contests: a gym counts as beatable when sustained autoclicker damage
    // can outpace the team's total HP before the timer runs out. The old
    // one-shot gate (attack >= Onix's 1399 HP) never fired early-game, so
    // the tutorial's "Defeat Pewter Gym" step fell through to side quests.
    // gymThreshold scales the estimate as a caution factor (1 = challenge
    // whenever the estimate says winnable).
    isGymBeatable(gym) {
        try {
            return this.canWinTimedBattle(gym.getPokemonList(), GameConstants.GYM_TIME || 30000, this.settings.gymThreshold || 1);
        } catch (e) {
            this.logError(e, 'isGymBeatable');
            return false;
        }
    },

    // Shared time-aware winnability estimate: can the autoclicker deal the
    // team's total HP within the battle's time limit? (20% safety margin.)
    canWinTimedBattle(list, ms, caution) {
        try {
            if (!list || !list.length) return true;
            let totalHP = 0;
            for (const p of list) totalHP += (p.maxHealth || 0);
            if (totalHP <= 0) return true;
            const atk = Math.max(1, this.c.clickAttack || 0);
            const ec = this.EC;
            const mult = Math.max(1, (ec && ec.autoClickMultiplier) || 1);
            const tps = Math.max(1, (ec && ec.ticksPerSecond) || 10);
            const seconds = (ms || 60000) / 1000;
            const capacity = atk * mult * tps * seconds * 0.8;
            return totalHP * (caution || 1) <= capacity;
        } catch (e) {
            this.logError(e, 'canWinTimedBattle');
            return false;
        }
    },

    /* --------------------------------------------- quest line / quests ==== */

    // The active quest line's current quest — the "main quest line" the bot
    // follows. Lines are checked in creation order; the first line whose
    // current quest maps to an actionable goal wins.
    questLineGoal() {
        let lines = [];
        try { lines = (App.game.quests.questLines && App.game.quests.questLines()) || []; } catch (e) { return null; }
        let stalled = null;   // why the first active line isn't driving (diag)
        for (const ql of lines) {
            if (!this.isActiveQuestLine(ql)) continue;
            let q = null;
            try { q = ql.curQuestObject(); } catch (e) { /* ignore */ }
            const goal = this.goalFromQuest(q);
            // A resting den yields here too: the next line's current quest
            // gets its turn instead of re-entering the frozen run.
            if (goal && !this.questGoalYields(goal)) {
                goal.questLine = ql.name;
                goal.via = 'quest-line';
                try { goal.questText = q.customDescription || q.defaultDescription || q.constructor.name || ''; } catch (e) { /* ignore */ }
                this.questLineDiag = '';
                return goal;
            }
            if (!stalled) {
                // The line is active but its current step drives nothing —
                // record why (unknown quest type, or a den resting) so the
                // overlay explains the silence instead of showing a bare
                // grind with "chain null" next to it.
                let label = '?';
                try { label = (ql.displayName ? ql.displayName() : ql.name) || '?'; } catch (e) { /* ignore */ }
                let step = '?';
                try { step = `${(ql.curQuest() || 0) + 1}/${ql.totalQuests}`; } catch (e) { /* ignore */ }
                let text = '';
                try { text = (q && (q.customDescription || q.defaultDescription)) || (q ? q.constructor.name : '') || ''; } catch (e) { /* ignore */ }
                if (text.length > 60) text = `${text.slice(0, 60)}…`;
                stalled = `${label} step ${step}: ${text} — ${goal ? 'den skipped' : 'no actionable goal'}`;
            }
        }
        this.questLineDiag = stalled || '';
        return null;
    },

    // Any in-progress quest from the random quest list (managed by Auto Quest
    // Completer). Same dispatcher as quest lines. A dungeon goal whose den
    // just failed and is resting YIELDS to the next quest — the short
    // workable ones the player sees sitting in the list (the Viridian
    // Forest wedge: re-enter a frozen run while better quests wait).
    questListGoal() {
        for (const q of this.c.quests) {
            const goal = this.goalFromQuest(q);
            if (goal && !this.questGoalYields(goal)) { goal.via = 'quest-list'; return goal; }
        }
        return null;
    },

    // A dungeon goal (a run, or the token-farm fallback for one) whose den
    // SKIPPED it — two straight failures, the party can't win it yet —
    // yields: the bot works other goals (and the quests that pay them)
    // until the skip expires, then retries with a party grown on the
    // quests worked in between. The GLOBAL run cooldown deliberately does
    // NOT yield a quest goal: it paces the OPTIONAL dungeon pass (priority
    // 4 gates on it itself) and the dex hunt (which skips resting dens on
    // its own — see dexHuntGoal), so a clearing-but-rare den can't spin
    // the bot through immediate re-entries either way. A quest-line or
    // list step that needs a clear re-enters the moment the run ends,
    // tokens permitting — paying a route grind between every run while
    // the wallet sits full was the wedge.
    questGoalYields(g) {
        if (!g) return false;
        let dName = null;
        if (g.type === 'dungeon') dName = g.dungeon;
        else if (g.tokenFarm && g.chainDungeon) dName = g.chainDungeon;
        if (!dName) return false;
        return Date.now() < (this.dungeonSkipUntil[dName] || 0);
    },

    /* ========================================= quest list lifecycle =======
     * The random quest list only pays out once its quests are BEGUN
     * (progress is tracked from begin() — an untouched quest never
     * advances) and CLAIMED (claim() pays the QP). The game caps
     * concurrent quests at 1-4 slots (Auto Quest Completer lifts that to
     * 10 when its own toggle is on). Until now nobody did this: the list
     * sat untouched, quest points never flowed, and the dex hunt's egg
     * purchases ran the wallet dry (the Ivysaur stall). The bot manages
     * the lifecycle itself, every tick:
     *
     *   • claim every completed quest — QP + quest XP; the game refreshes
     *     the list for free once all are claimed,
     *   • begin the best remaining quests into free slots: quests the bot
     *     can ACT on first (goalFromQuest maps to a real goal RIGHT NOW),
     *     then by QP reward. Quest types whose activity switch is off —
     *     or the game still has locked — are skipped: a slot that can
     *     never progress is a wasted slot. So is a slot spent on a den
     *     that just failed and is resting (questGoalYields),
     *   • quit a resting den quest when the slots are full and a short
     *     workable quest waits in the list — the quit returns it to the
     *     pool for its retry, and the slot goes to real work
     *     (the Viridian Forest wedge),
     *   • recycle a dead OR clogged list (money-gated, rate-limited):
     *     nothing in progress and nothing workable left — or slots full
     *     of quests the bot can't drive whose progress hasn't moved for
     *     3 minutes (the long-tail fillers that froze the QP income
     *     behind the Raichu stone).
     * ==================================================================== */

    questListPass() {
        if (!this.settings.doQuests) return;
        try {
            const qs = App.game.quests;
            const list = qs.questList() || [];

            // 1. Claim everything completed — QP flows, slots free up.
            for (let i = 0; i < list.length; i++) {
                const q = list[i];
                if (!q || typeof q.isCompleted !== 'function') continue;
                try {
                    if (q.isCompleted() && !q.claimed()) {
                        const pts = q.pointsReward || 0;
                        qs.claimQuest(i);
                        this.logAction(`Claimed quest "${this.questLabel(q)}"${pts ? ` — +${pts} QP` : ''}`);
                    }
                } catch (e) { /* per-quest: keep claiming the rest */ }
            }

            // 2. Begin the best remaining quests into free slots. The list
            //    may have been regenerated by the all-claimed free refresh
            //    inside claimQuest, so re-read it each round.
            while (qs.canStartNewQuest()) {
                const fresh = qs.questList() || [];
                const idx = this.bestQuestToBegin(fresh);
                if (idx < 0) break;
                const q = fresh[idx];
                const wasStarted = q.inProgress();
                try { qs.beginQuest(idx); } catch (e) { break; }
                if (q.inProgress() === wasStarted) break;   // begin didn't take — stop
                this.logAction(`Started quest "${this.questLabel(q)}"${q.pointsReward ? ` — ${q.pointsReward} QP on claim` : ''}`);
            }

            // 2b. Free a slot for the quests that ARE workable: when the
            //     slots are full and the list holds an unstarted quest the
            //     bot would begin, quit an in-progress quest that is just
            //     yielding (a den resting after a failed run). The quit
            //     quest returns to the list and rejoins the pool the
            //     moment its rest expires — bestQuestToBegin skips
            //     resting-den quests meanwhile, so it can't churn back
            //     into the slot. (The player-visible case: short quests
            //     sitting available while a frozen Viridian Forest run
            //     holds the slot.)
            try {
                // Free a slot only BETWEEN runs — churning quests while a
                // den run is in flight would quit the very quest being run.
                if (!qs.canStartNewQuest() && !this.dungeonRunActive) {
                    const fresh = qs.questList() || [];
                    const candidate = this.bestQuestToBegin(fresh);
                    if (candidate >= 0) {
                        for (const q of (qs.currentQuests() || [])) {
                            const g = this.goalFromQuest(q);
                            if (q && g && this.questGoalYields(g)) {
                                const label = this.questLabel(q);
                                q.quit();
                                this.logAction(`Quit yielded quest "${label}" — freeing its slot for "${this.questLabel(fresh[candidate])}"`);
                                break;
                            }
                        }
                    }
                }
            } catch (e) { /* ignore */ }

            // 3. Stall tracking for the in-progress quests: a quest whose
            //    progress() hasn't moved for STALL_WINDOW has stopped
            //    earning — the long-tail list fillers (shinies, rare
            //    captures, 500-kill routes) that clog the slots while the
            //    QP income sits at zero. The Raichu wedge: ten stalled
            //    slots, no free ones, a 70-QP wallet against a 2.5k stone.
            const STALL_WINDOW = 3 * GameConstants.MINUTE;
            const nowMs = Date.now();
            const seen = this._questProgress || {};
            const nextSeen = {};
            let anyActionable = false;
            let allStalled = true;
            for (const q of (qs.currentQuests() || [])) {
                if (!q) continue;
                try { const g = this.goalFromQuest(q); if (g && !this.questGoalYields(g)) anyActionable = true; } catch (e) { /* per-quest */ }
                let p = null;
                try { p = (typeof q.progress === 'function') ? q.progress() : null; } catch (e) { /* per-quest */ }
                const key = this.questKey(q);
                if (p === null || p === undefined || isNaN(p)) { allStalled = false; continue; }
                const prev = seen[key];
                const at = (prev && prev.p === p) ? prev.at : nowMs;   // first sighting (or a change) arms the window
                nextSeen[key] = { p, at };
                if (nowMs - at < STALL_WINDOW) allStalled = false;
            }
            this._questProgress = nextSeen;

            // 4. Refresh a dead OR clogged list:
            //    • dead: nothing in progress AND nothing workable left to
            //      begin. (The all-claimed case already refreshed for free
            //      inside claimQuest.)
            //    • clogged: slots full of quests the bot can't drive
            //      (no goalFromQuest) and none has progressed for
            //      STALL_WINDOW. The game's own escape hatch is the
            //      refresh — it quits the current quests and regenerates
            //      the list, which is the only QP income path left.
            //    Money-gated and rate-limited so a permanently unworkable
            //    list can't drain the wallet every tick.
            try {
                const current = qs.currentQuests() || [];
                const fresh = qs.questList() || [];
                const dead = current.length === 0 && this.bestQuestToBegin(fresh) < 0;
                const clogged = !dead && current.length > 0 && !anyActionable && allStalled;
                if ((dead || clogged)
                    && (qs.isRefreshFree() || qs.canAffordRefresh())
                    && nowMs - (this._lastQuestRefresh || 0) > 5 * GameConstants.MINUTE) {
                    this._lastQuestRefresh = nowMs;
                    qs.refreshQuests();
                    this.logAction(dead ? 'Refreshed the quest list — nothing workable left'
                        : `Refreshed the quest list — recycled ${current.length} stalled quest${current.length === 1 ? '' : 's'} for QP income`);
                }
            } catch (e) { /* ignore */ }
        } catch (e) { this.logError(e, 'questListPass'); }
    },

    /* ============================================ Oak Item equipping ====
     * UseOakItemQuest — "Equip the Magic Ball and capture 300 wild
     * Pokémon" — counts the item's USES, and OakItem.use() only counts
     * while the item is ACTIVE. An unequipped quest can never progress:
     * it sits in a slot until the clog detector recycles it. But equipping
     * is not only for quests: every item's bonus is permanent and an item
     * only gains EXP while equipped, so this pass equips EVERY unlocked
     * item — the active quests' items first (lines outrank the random
     * list), then the rest in enum order — filling each free slot (1 at
     * 20 catches, 2 at 50, 3 at 100) as soon as it opens, and levels the
     * EQUIPPED items when their EXP is full and the wallet allows
     * (shopping-gated).
     * ==================================================================== */

    oakItemPass() {
        try {
            const oi = App.game.oakItems;
            if (!oi || !oi.itemList) return;
            const wanted = [];
            try {
                const lines = (App.game.quests.questLines && App.game.quests.questLines()) || [];
                for (const ql of lines) {
                    if (!this.isActiveQuestLine(ql)) continue;
                    let q = null;
                    try { q = ql.curQuestObject(); } catch (e) { /* ignore */ }
                    if (q && q.constructor && q.constructor.name === 'UseOakItemQuest' && q.item !== undefined) {
                        wanted.push({ item: q.item, label: this.questLabel(q) });
                    }
                }
            } catch (e) { /* ignore */ }
            try {
                for (const q of (App.game.quests.currentQuests && App.game.quests.currentQuests()) || []) {
                    if (q && q.constructor && q.constructor.name === 'UseOakItemQuest' && q.item !== undefined) {
                        wanted.push({ item: q.item, label: this.questLabel(q) });
                    }
                }
            } catch (e) { /* ignore */ }
            const labelFor = new Map();
            for (const w of wanted) if (!labelFor.has(w.item)) labelFor.set(w.item, w.label);
            // Desired equipment: the quests' items first, then EVERY other
            // unlocked item in enum order — each one gets equipped as soon
            // as a slot frees up instead of waiting for a quest to ask.
            // The keep list is a deterministic slice of that order: the
            // same state always yields the same equipment (nothing
            // churns), quest items lead the list (so the single-slot
            // stage's activate() deactivateAll can never evict one for a
            // filler), and bestQuestToBegin's "workable?" gate stays in
            // agreement with what actually ends up equipped.
            const desired = [];
            const want = (i) => { if (desired.indexOf(i) < 0 && oi.isUnlocked(i)) desired.push(i); };
            for (const w of wanted) want(w.item);
            for (let i = 0; i < oi.itemList.length; i++) want(i);
            const keep = desired.slice(0, oi.maxActiveCount());
            for (let i = 0; i < oi.itemList.length; i++) {
                if (oi.isActive(i) && keep.indexOf(i) < 0) oi.deactivate(i);
            }
            for (const i of keep) {
                if (oi.isActive(i)) continue;
                oi.activate(i);
                if (oi.isActive(i)) {
                    const label = labelFor.get(i);
                    this.logAction(label
                        ? `Equipped ${this.oakItemName(i)} — quest "${label}" needs it`
                        : `Equipped ${this.oakItemName(i)}`);
                }
            }
            // Level what's equipped when the EXP is full and the wallet
            // allows — the bonus is permanent and the quests keep paying
            // while the item works. An item that is EXP-full but wallet-
            // short is the silent stall ("not leveling"): say so, throttled
            // per item, so the Log Book explains the hold instead of the
            // item sitting at level 0 with no word.
            if (this.settings.doShopping) {
                if (!this.oakLevelGateAt) this.oakLevelGateAt = {};
                const now = Date.now();
                for (let i = 0; i < oi.itemList.length; i++) {
                    const item = oi.itemList[i];
                    if (!item || !item.isActive || typeof item.canBuy !== 'function') continue;
                    if (!item.canBuy()) {
                        try {
                            if (typeof item.hasEnoughExp === 'function' && item.hasEnoughExp()
                                && typeof item.canAfford === 'function' && !item.canAfford()
                                && now - (this.oakLevelGateAt[i] || 0) >= 5 * GameConstants.MINUTE) {
                                this.oakLevelGateAt[i] = now;
                                const cost = item.calculateCost();
                                const amt = cost ? this.fmt(cost.amount) : '?';
                                const cur = cost ? GameConstants.Currency[cost.currency] : null;
                                this.logAction(`${this.oakItemName(i)} is EXP-full — ${cur === 'money' ? '$' + amt : `${amt} ${cur || ''}`.trim()} to level it`);
                            }
                        } catch (e) { /* per-item */ }
                        continue;
                    }
                    // The shop-Pokémon savings reserve: an Oak level-up
                    // also waits for the pending target's price in the
                    // level-up currency (Pokémon always wins). The goal
                    // line names the saving, so the hold needs no note
                    // of its own.
                    try {
                        const cost = item.calculateCost();
                        if (cost && !App.game.wallet.hasAmount(
                            new Amount(cost.amount + this.shopMonReserve(cost.currency), cost.currency))) {
                            continue;
                        }
                    } catch (e) { /* per-item */ }
                    const lv = item.level || 0;
                    try { item.buy(); } catch (e) { /* ignore */ }
                    if ((item.level || 0) > lv) this.logAction(`Leveled ${this.oakItemName(i)} to ${item.level}`);
                }
            }
        } catch (e) { this.logError(e, 'oakItemPass'); }
    },

    oakItemName(idx) {
        const names = ['Magic Ball', 'Amulet Coin', 'Rocky Helmet', 'EXP Share', 'Sprayduck',
            'Shiny Charm', 'Magma Stone', 'Cell Battery', 'Squirtbottle', 'Sprinklotad',
            'Explosive Charge', 'Treasure Scanner'];
        return names[idx] || `Oak Item #${idx}`;
    },

    // Index of the best quest to BEGIN: actionable quests first (the bot
    // can drive them to completion), then by QP reward (the game's own
    // list sort), then by list order. Returns -1 when nothing is workable.
    bestQuestToBegin(list) {
        // Quest type -> the bot's activity switch that drives its progress.
        // Types absent here advance through ordinary play (catching, money,
        // shopping, trainer battles, ...) and are always workable.
        const gates = {
            HarvestBerriesQuest: 'doFarm',
            GainFarmPointsQuest: 'doFarm',
            MineLayersQuest: 'doMine',
            MineItemsQuest: 'doMine',
            HatchEggsQuest: 'doHatchery',
            ClearBattleFrontierQuest: 'doFrontier',
        };
        let best = -1;
        let bestScore = null;
        for (let i = 0; i < list.length; i++) {
            const q = list[i];
            if (!q || typeof q.isCompleted !== 'function') continue;
            try {
                if (q.inProgress() || q.isCompleted()) continue;
                const gate = gates[q.constructor.name];
                if (gate && !this.settings[gate]) continue;
                const canC = q.constructor.canComplete;
                if (typeof canC === 'function' && !canC.call(q.constructor)) continue;
                // UseOakItemQuest: only workable when its item is — or can
                // be — EQUIPPED. The quest counts the item's uses, and an
                // item only gains uses while active; a locked item (the
                // catch gate) or zero oak slots means a dead quest slot.
                // A FULL slot is not: the keep-list puts quest items
                // first, so beginning the quest equips its item (taking
                // the slot from a filler if one is equipped).
                if (q.constructor.name === 'UseOakItemQuest') {
                    try {
                        const oi = App.game.oakItems;
                        if (oi && q.item !== undefined
                            && !(oi.isUnlocked(q.item) && oi.maxActiveCount() > 0)) continue;
                    } catch (e) { /* per-quest */ }
                }
                const g = this.goalFromQuest(q);
                // A resting den quest (just failed, inside its rest window)
                // is NOT begun: its goal yields in questListGoal too, so a
                // slot spent on it is a slot wasted until the rest expires
                // — and the slot-freeing quit in questListPass can't churn
                // (quit → re-begin the same quest → fail → quit…). It
                // rejoins the pool the moment its rest expires and the
                // party has grown on the quests worked in between.
                if (g && this.questGoalYields(g)) continue;
                const score = (g !== null ? 0 : 1e12) - (q.pointsReward || 0);
                if (bestScore === null || score < bestScore) { bestScore = score; best = i; }
            } catch (e) { /* per-quest */ }
        }
        return best;
    },

    questLabel(q) {
        try { return q.customDescription || q.defaultDescription || q.constructor.name || '?'; }
        catch (e) { return '?'; }
    },

    // Stable per-quest identity for the stall snapshot: type + the quest's
    // target (route/pokemon/gym/dungeon) + amount. Quest types are unique
    // within a generated list, so collisions are near-impossible; a stale
    // key after a refresh just re-arms the stall window for the new quest.
    questKey(q) {
        try {
            let k = q.constructor.name;
            if (q.route !== undefined && q.region !== undefined) k += `|${q.region}:${q.route}`;
            if (q.pokemon && q.pokemon.name) k += `|${q.pokemon.name}`;
            if (q.gymTown) k += `|${q.gymTown}`;
            if (q.dungeon) k += `|${q.dungeon}`;
            k += `|${q.amount || 0}`;
            return k;
        } catch (e) { return 'q'; }
    },

    // Map a quest to a bot goal. Returns null for passive quests (catching,
    // money, tokens, mining, berries, ...) that progress on their own while
    // the bot does anything else.
    goalFromQuest(q) {
        if (!q) return null;

        // MultipleQuestsQuest: several sub-quests progress together
        if (Array.isArray(q.quests)) {
            for (const sub of q.quests) {
                const goal = this.goalFromQuest(sub);
                if (goal) return goal;
            }
            return null;
        }

        const t = q.constructor.name;
        switch (t) {
            case 'DefeatPokemonsQuest': {
                // Grind the quest's route until the kills are done
                if (q.route && q.region !== undefined && MapHelper.accessToRoute(q.route, q.region)) {
                    return { type: 'route', route: q.route, region: q.region };
                }
                return null;
            }

            case 'DefeatGymQuest': {
                const gym = q.gymTown && GymList[q.gymTown];
                if (gym && gym.isUnlocked() && this.gymAccessTown(gym)
                    && this.isGymBeatable(gym) && Date.now() >= (this.gymCooldown[gym.town] || 0)) {
                    return { type: 'gym', gym };
                }
                return null;
            }

            case 'DefeatDungeonQuest':
            case 'DefeatDungeonBossQuest': {
                // Full chain-walk: locked town requirements (Berry Forest's
                // 29 Route 29 kills) become grind goals instead of drift.
                const g = this.dungeonGoalFor(q.dungeon);
                if (g) return g;
                return null;
            }

            case 'DefeatTemporaryBattleQuest': {
                // Rival steps of a quest line (Team Rocket's Blue 5) and the
                // odd list quest. Unlocked + winnable + off cooldown →
                // challenge it (priority 0 usually gets there first; this is
                // the line's own path when priority 0 deferred it behind the
                // dex or a loss cooldown is still running). Unlocked but the
                // party can't win it yet → the battle IS the step: grow the
                // party on the best route, labeled so the overlay explains
                // the grind instead of the line falling silent onto the
                // default route. Locked → walk the battle's unlock chain.
                const b = (typeof TemporaryBattleList !== 'undefined') ? TemporaryBattleList[q.temporaryBattle] : null;
                if (!b) return null;
                let unlocked = false;
                try { unlocked = b.isUnlocked(); } catch (e) { unlocked = false; }
                if (!unlocked) return this.findGymPrepGoal(b, 0);
                if (this.canWinTemporaryBattle(b) && Date.now() >= (this.tempBattleCooldown[b.name] || 0)) {
                    return { type: 'tempBattle', battle: b };
                }
                return { type: 'route', route: this.bestRoute(), region: this.c.region, prepFor: this.battleLabel(b) };
            }

            case 'GainTokensQuest': {
                // Captures are the token source (each capture pays
                // routeDungeonTokens; dungeon captures pay NOTHING and
                // the run itself SPENDS the entry tokens). Grind the best
                // route — the wallet grows instead of draining on runs.
                return { type: 'route', route: this.bestRoute(), region: this.c.region, tokenFarm: true };
            }

            case 'CaptureSpecificPokemonQuest': {
                // Grind a route where the target Pokémon spawns so the
                // captures actually count (easiest spawn route first).
                if (q.pokemon && q.pokemon.name) {
                    const target = this.findRouteForPokemon(q.pokemon.name);
                    if (target) return { type: 'route', route: target.route, region: target.region };
                }
                return null;
            }

            case 'TalkToNPCQuest': {
                if (q.npc) {
                    const town = this.findNpcTown(q.npc);
                    if (town) {
                        if (MapHelper.accessToTown(town)) return { type: 'talkNPC', npc: q.npc, town };
                        // The town is not reachable yet: walk its
                        // requirements so the chain stays actionable
                        // instead of wedging on a goal that can never
                        // execute (the Game Corner / Rock Tunnel stalls).
                        const prep = this.prepGoalFromTownName(town, 0, new Set());
                        if (prep) return prep;
                    }
                }
                return null;
            }

            default:
                return null;   // passive quest types
        }
    },

    // Which town hosts a given NPC (TownList entries carry `npcs` arrays).
    findNpcTown(npc) {
        try {
            for (const name in TownList) {
                const town = TownList[name];
                if (town.npcs && town.npcs.indexOf(npc) >= 0) return town.name;
            }
        } catch (e) { this.logError(e, 'findNpcTown'); }
        return null;
    },

    // Grind the easiest accessible route where the Pokémon
    // ACTUALLY spawns. Capture quests progress fastest where every defeat
    // is a capture attempt, and getRoutesByRegion lists routes in difficulty
    // order — so the first matching route is the easy choice.
    // Water spawns follow the game's own gate (RouteHelper): a water Pokémon
    // only appears when the Super Rod is owned OR the route has no land
    // spawns at all. The rod is a veteran-shop carry-over a first save may
    // never see, so counting raw water lists wedged the dex hunt on a route
    // that could never produce the native (the Psyduck stall — the dungeon
    // pass covers it instead: Seafoam / Berry Forest / Cerulean Cave).
    //
    // Ivysaur stall (v0.6.3): Ivysaur has no route spawn at all — its only
    // "dungeon" is Galar's Max Lair (a string enemy, so it lands in the
    // spawn map even while the den is locked). The dungeon pass chained to
    // it, found no town prep (its gate is the quest line 'The Lair of
    // Giants'), and fell through to farming tokens for a 33.9M-cost den
    // that can never open in Kanto — "Grinding Route 3 — hunting Ivysaur"
    // forever, while the real source (a grass egg → Bulbasaur → level
    // evolution) sat one pass later. Cross-region dungeons are now skipped
    // here and in huntSourceGoal; the native resolves through its egg /
    // evolution source instead.
    findRouteForPokemon(name) {
        const region = this.c.region;
        try {
            const rod = this.hasFishingRod();
            const routes = Routes.getRoutesByRegion(region) || [];
            for (const r of routes) {
                const p = r.pokemon;
                if (!p) continue;
                const waterOk = rod || (p.land && p.land.length === 0);
                const spawns = (p.land && p.land.indexOf(name) >= 0)
                    || (p.headbutt && p.headbutt.indexOf(name) >= 0)
                    || (waterOk && p.water && p.water.indexOf(name) >= 0);
                if (spawns && MapHelper.accessToRoute(r.number, region)) return { route: r.number, region };
            }
        } catch (e) { this.logError(e, 'findRouteForPokemon'); }
        return null;
    },

    // Super Rod owned? The game's only rod — a veteran-shop carry-over
    // (visible only when a PREVIOUS save had one), so a first playthrough
    // may never get it. Gates every water spawn (RouteHelper's own check).
    hasFishingRod() {
        try { return App.game.keyItems.hasKeyItem(KeyItemType.Super_rod); } catch (e) { return false; }
    },

    // First trainer battle that is unlocked, not yet beaten, not on a loss
    // cooldown, and beatable with the current click attack.
    findTemporaryBattle() {
        if (typeof TemporaryBattleList === 'undefined') return null;
        const now = Date.now();
        for (const name in TemporaryBattleList) {
            const b = TemporaryBattleList[name];
            if (!b || typeof b.isUnlocked !== 'function' || !b.isUnlocked()) continue;
            let beaten = 0;
            try { beaten = App.game.statistics.temporaryBattleDefeated[GameConstants.getTemporaryBattlesIndex(b.name)](); } catch (e) { beaten = 0; }
            if (beaten > 0) continue;                                  // already won
            if (now < (this.tempBattleCooldown[name] || 0)) continue;  // lost recently
            if (!this.canWinTemporaryBattle(b)) continue;              // can't win in time
            return b;
        }
        return null;
    },

    // Time-aware winnability estimate for trainer battles (shared helper):
    // the trainer team's total HP versus sustained damage over the limit.
    canWinTemporaryBattle(battle) {
        return this.canWinTimedBattle(battle.getPokemonList(), GameConstants.TEMP_BATTLE_TIME || 60000, 1);
    },

    // "Rival Blue (Blue 1)" — display name plus the internal battle key,
    // since several battles share a display name (Blue 1 vs Blue 2).
    battleLabel(b) {
        if (!b) return 'a Trainer';
        const dn = b.getDisplayName ? b.getDisplayName() : b.name;
        return (b.name && b.name !== dn) ? `${dn} (${b.name})` : dn;
    },

    // An unbeaten trainer battle carrying a `less` badge requirement for a
    // badge the player doesn't have yet locks forever the moment that badge
    // is earned (Blue 1/Gary: GymBadgeRequirement(Boulder, less), and the
    // tutorial hands out Boulder early). While it is still locked by route
    // kills, return the first accessible unlock route so the bot can save
    // the battle before the quest line walks it into the badge gym.
    findAtRiskTempBattle() {
        if (typeof TemporaryBattleList === 'undefined') return null;
        for (const name in TemporaryBattleList) {
            const b = TemporaryBattleList[name];
            if (!b || !b.requirements) continue;
            let beaten = 0;
            try { beaten = App.game.statistics.temporaryBattleDefeated[GameConstants.getTemporaryBattlesIndex(b.name)](); } catch (e) { beaten = 0; }
            if (beaten > 0) continue;                    // already won
            if (b.isUnlocked()) continue;                // priority 0 handles it
            let expirable = false;
            const unlockRoutes = [];
            for (const r of b.requirements) {
                if (!r || !r.constructor) continue;
                if (r.constructor.name === 'GymBadgeRequirement'
                    && r.option === GameConstants.AchievementOption.less) {
                    if (!this.hasBadge(r.badge)) expirable = true;   // badge not earned yet → clock is ticking
                } else if (r.constructor.name === 'RouteKillRequirement' && !r.isCompleted()) {
                    unlockRoutes.push(r);
                }
            }
            if (!expirable || !unlockRoutes.length) continue;
            for (const r of unlockRoutes) {
                if (MapHelper.accessToRoute(r.route, r.region)) {
                    return { battle: b, label: this.battleLabel(b), route: r.route, region: r.region };
                }
            }
        }
        return null;
    },

    // Purpose check for OPTIONAL dungeon runs: a run must earn its token
    // cost — a first clear, or a native the Pokédex is still missing
    // (dungeon spawns are exactly where dex-locked Pokémon live; the game
    // even hides them on purpose for the Pokédex challenge). Purposeless
    // re-runs return null and the bot grinds routes instead. Cached 60s —
    // the spawn scan touches every enemy table.
    dungeonRunPurpose(dName) {
        const cached = this.purposeCache && this.purposeCache[dName];
        if (cached && Date.now() - cached.at < 60 * GameConstants.SECOND) return cached.purpose;
        let purpose = null;
        const d = dungeonList[dName];
        try {
            let cleared = 0;
            try { cleared = App.game.statistics.dungeonsCleared[GameConstants.getDungeonIndex(dName)](); } catch (e) { /* ignore */ }
            if (cleared === 0) {
                purpose = 'first clear';
            } else if (d && typeof d.allAvailablePokemon === 'function') {
                const caughtIds = new Set();
                for (const p of App.game.party.caughtPokemon) { if (p && p.id > 0) caughtIds.add(Math.floor(p.id)); }
                for (const name of d.allAvailablePokemon() || []) {
                    try {
                        const poke = PokemonHelper.getPokemonByName(name);
                        if (poke && poke.id > 0 && !caughtIds.has(Math.floor(poke.id))) { purpose = `missing ${name}`; break; }
                    } catch (e) { /* ignore */ }
                }
            }
        } catch (e) { this.logError(e, 'dungeonRunPurpose'); }
        if (!this.purposeCache) this.purposeCache = {};
        this.purposeCache[dName] = { purpose, at: Date.now() };
        return purpose;
    },

    // The other travel gate is satisfied: the next region's starting town
    // is unlocked (or we are at the last region — dex hunting still pays).
    // Used to tell "travel blocked by the Pokédex" (→ hunt) apart from
    // "travel blocked by story progress" (→ keep playing).
    travelOtherwiseReady() {
        try {
            if (player.highestRegion() >= GameConstants.MAX_AVAILABLE_REGION) return true;
            const next = GameConstants.StartingTowns[player.highestRegion() + 1];
            return !next || !TownList[next] || TownList[next].isUnlocked();
        } catch (e) { return false; }
    },

    // Pokédex progress on the achievement's own basis: unique NATIVE
    // catches in the current region vs. the 'X Master' requirement — the
    // same count ableToTravel() gates on. Missing names are deduped by
    // base id (forms share a dex slot). Cached 30s: the native scan
    // touches the whole Pokémon list.
    dexStatus() {
        const now = Date.now();
        if (this.dexCache && now - this.dexCacheAt < 30 * GameConstants.SECOND) return this.dexCache;
        const status = { active: false, caught: 0, total: 0, complete: true, missing: [] };
        try {
            const region = this.c.region;
            status.active = App.game.challenges.list.requireCompletePokedex.active();
            const caughtIds = new Set();
            for (const p of App.game.party.caughtPokemon) {
                if (!p || p.id <= 0) continue;
                try { if (PokemonHelper.calcNativeRegion(p.name) === region) caughtIds.add(Math.floor(p.id)); } catch (e) { /* ignore */ }
            }
            status.total = PokemonHelper.calcUniquePokemonsByRegion(region);
            status.caught = caughtIds.size;
            const seenIds = new Set();
            for (const p of pokemonList) {
                let id = -1;
                try {
                    if (PokemonHelper.calcNativeRegion(p.name) !== region) continue;
                    id = Math.floor(p.id);
                } catch (e) { continue; }
                if (id < 0 || seenIds.has(id)) continue;
                seenIds.add(id);
                if (!caughtIds.has(id)) status.missing.push(p.name);
            }
            status.complete = status.caught >= status.total && status.missing.length === 0;
        } catch (e) { this.logError(e, 'dexStatus'); }
        this.dexCache = status;
        this.dexCacheAt = now;
        return status;
    },

    // The Pokédex rule in force AND the current region's dex still
    // incomplete: cross-region work waits at home until the dex is done —
    // the challenge's "complete the regional Pokédex before moving on",
    // enforced even when the in-game challenge was disabled for good by
    // the migration prompt (pokedexFirst covers that case).
    dexBlocksCross() {
        try {
            const dex = this.dexStatus();
            return (dex.active || this.settings.pokedexFirst) && !dex.complete;
        } catch (e) { return false; }
    },

    // The region a goal targets — null when it has no location or the
    // region can't be resolved (unresolvable goals are never deferred).
    // Route goals carry .region; gyms and trainer battles resolve through
    // their parent town (TownContent.parent, set by Town.ts's addParent);
    // NPC goals through their town; dungeons through RegionDungeons.
    goalRegion(g) {
        if (!g) return null;
        try {
            if (g.region !== undefined && g.region !== null) return g.region;
            const content = g.gym || g.battle;
            if (content) {
                if (content.parent && content.parent.region !== undefined) return content.parent.region;
                const t = (typeof TownList !== 'undefined') ? TownList[content.town] : null;
                return (t && t.region !== undefined) ? t.region : null;
            }
            if (g.town) {
                const t = (typeof TownList !== 'undefined') ? TownList[g.town] : null;
                if (t && t.region !== undefined) return t.region;
            }
            if (g.dungeon && GameConstants.RegionDungeons) {
                for (let r = 0; r < GameConstants.RegionDungeons.length; r++) {
                    const names = GameConstants.RegionDungeons[r] || [];
                    if (names.indexOf(g.dungeon) >= 0) return r;
                }
            }
        } catch (e) { /* ignore */ }
        return null;
    },

    // True when the Pokédex gate is on, the dex is incomplete, and `g`
    // targets a region other than the player's. Deferring such goals is
    // what makes the gate bite: the badge chain's next gym (Falkner,
    // Johto) sits at priority 0.75 — ABOVE travel (2) — so once it became
    // computable the travel branch (and its dex gate) never ran again and
    // the bot left with gaps. Deferred goals fall through to the travel
    // branch, which hunts at home instead.
    dexDefersGoal(g) {
        if (!g || !this.dexBlocksCross()) return false;
        const gr = this.goalRegion(g);
        return gr !== null && gr !== this.c.region;
    },

    // Grind the easiest accessible route where a missing native spawns —
    // every defeat is a capture attempt, so the dex fills as we play.
    // Pass 2 covers the Pokédex challenge's favorite trick: natives the
    // game HIDES in dungeons (no route spawn at all) — those become a
    // dungeon goal via the full chain-walk (town gates, tokens). Only
    // dungeons of the CURRENT region qualify: a cross-region den is
    // unreachable while the dex gate keeps the player home (see the
    // Ivysaur stall note on findRouteForPokemon). Pass 3 covers natives
    // whose SOURCE is an evolution prevolution or a breeding adult — hunt
    // that source instead. Only truly source-less misses (event/gift) fall
    // through to travel.
    dexHuntGoal(dex) {
        for (const name of dex.missing) {
            const target = this.findRouteForPokemon(name);
            if (target) return { type: 'route', route: target.route, region: target.region, via: 'pokedex', huntName: name };
        }
        const map = this.dungeonSpawnMap();
        for (const name of dex.missing) {
            try {
                const poke = PokemonHelper.getPokemonByName(name);
                const key = poke && poke.id > 0 ? Math.floor(poke.id) : -1;
                for (const dName of (key >= 0 && map[key]) || []) {
                    if (!this.dungeonInCurrentRegion(dName)) continue;
                    if (this.dungeonResting(dName)) continue;   // just ran / skipped — other goals go first
                    const g = this.dungeonGoalFor(dName);
                    if (g) { g.via = 'pokedex'; g.huntName = name; return g; }
                }
            } catch (e) { /* ignore */ }
        }
        // Pass 3: natives whose SOURCE is an evolution prevolution or a
        // breeding adult (no route/dungeon spawn of their own) — hunt that
        // source so it can be caught, then evolved/bred into the native.
        const sg = this.dexSourceHuntGoal(dex);
        if (sg) return sg;
        return null;
    },

    /* ============================================ Pokédex supply passes ===
     * Natives the route/dungeon passes can't reach come from the HATCHERY
     * and EVOLUTION machinery instead:
     *
     *   • Eggs       — an egg ITEM (quest points) hatches a regional pool;
     *                  the type picks the pool, the player's highest region
     *                  decides which regions are in it. Buy + stock the type,
     *                  Enhanced Auto Hatchery (autoEgg) places it, and
     *                  whatever hatches lands in the party and the dex.
     *   • Evolution  — a STONE evolution fires as soon as the stone is stocked
     *                  and the prevolution is in the party; a LEVEL evolution
     *                  fires automatically on level-up. The prevolution itself
     *                  is hunted (route/dungeon) when it is still missing.
     *   • Breeding   — baby Pokémon come from breeding their adult form
     *                  (level 100); the hatchery's breeding loop (autoHatchMon)
     *                  does it once the adult is caught and leveled.
     *   • Fossils    — dug by the mine, revived by the hatchery (autoFossil).
     *
     * dexSupplyPass() runs the buy/trigger SIDE EFFECTS every tick while the
     * dex gate bites (independent of travel readiness); dexSourcePending()
     * keeps the blimp grounded while those sources are still resolving; and
     * dexSourceHuntGoal() redirects grinding to catch a missing source.
     * While the Explorer Kit is unbought the BUY side of these passes
     * holds its quest points (kitPending) — the Underground comes first.
     * ==================================================================== */

    dexSupplyPass() {
        try {
            if (!this.dexBlocksCross()) { this.dexHoldHint = null; this.lastDexBlockNote = null; return; }
            const dex = this.dexStatus();
            // The passes report their SPECIFIC blocker (a dry wallet, a shop
            // that doesn't stock the stone yet) instead of the blimp sitting
            // on a generic "resolving at home" note — "grinding forever to
            // hatch eggs it didn't have" is only visible when the bot says
            // what the eggs cost and what the wallet holds.
            let note = null;
            if (this.settings.doEggHunt) note = this.dexEggPass(dex) || note;
            if (this.settings.doEvoHunt) note = this.dexEvolvePass(dex) || note;
            this.dexHoldHint = this.dexSourcePending(dex)
                ? (note || 'dex gate: eggs/evolutions/fossils resolving at home')
                : null;
            // A NEW blocker lands in the Log Book, throttled so a persistent
            // constraint doesn't spam the stream.
            if (note !== this.lastDexBlockNote) {
                const now = Date.now();
                if (note && (!this.lastDexBlockNoteAt || now - this.lastDexBlockNoteAt >= 5 * GameConstants.MINUTE)) {
                    this.lastDexBlockNoteAt = now;
                    this.logAction(`Dex hold: ${note}`);
                }
                this.lastDexBlockNote = note;
            }
        } catch (e) { this.logError(e, 'dexSupplyPass'); }
    },

    // Buy + stock an egg item for every missing native that hatches from one.
    // Pure side effect: the travel gate already holds the blimp until the
    // native hatches, so there is nothing to block on — the hatchery does the
    // waiting. Keeps a small buffer so placements never run dry between ticks.
    // Returns a blocker note ("Grass_egg needs 1000 QP — wallet holds 340")
    // when the wallet is the constraint, so the overlay/Log Book can say why
    // the pipeline is dry instead of the bot silently grinding.
    dexEggPass(dex) {
        if (!this.settings.doHatchery) return null;         // no hatchery -> nobody places eggs
        try { if (!App.game.breeding.canAccess()) return null; } catch (e) { return null; }
        let highest = 0;
        try { highest = player.highestRegion(); } catch (e) { return null; }
        for (const name of dex.missing) {
            const eggName = this.eggTypeFor(name, highest);
            if (!eggName) continue;                        // not hatchable from an egg item
            const item = ItemList[eggName];
            if (!item) continue;
            let owned = 0;
            try { owned = player.itemList[eggName](); } catch (e) { continue; }
            if (owned >= GAMEPLAYBOT_EGG_BUFFER) continue;
            try {
                const want = GAMEPLAYBOT_EGG_BUFFER - owned;
                // The QP reservation: an egg refill is affordable at 1000
                // QP while the kit needs 5000 (or a shop-Pokémon target
                // is saving) — buying eggs every time the wallet passes
                // them starves the claim they precede. Hold instead;
                // buyKeyItems (or buying the target) lifts the hold the
                // same tick the wallet covers it.
                const hold = this.qpHoldReason();
                if (hold) {
                    return `${want} × ${item.displayName || eggName} on hold — ${hold}`;
                }
                const cost = new Amount(item.totalPrice(want), item.currency);
                if (!App.game.wallet.hasAmount(cost)) {
                    return `${want} × ${item.displayName || eggName} for ${this.fmt(cost.amount)} ${this.currencyLabel(item.currency)} — wallet holds ${this.fmt(this.walletFor(item.currency))}`;
                }
                item.buy(want);
                this.logAction(`Bought ${want} × ${item.displayName || eggName} — dex hunt for ${name}`);
            } catch (e) { this.logError(e, 'dexEggPass'); }
        }
        return null;
    },

    // Wallet amount for a currency, for blocker notes.
    walletFor(currency) {
        try {
            if (currency === GameConstants.Currency.questPoint) return this.c.questPoints;
            if (currency === GameConstants.Currency.money) return this.c.money;
            if (currency === GameConstants.Currency.dungeonToken) return this.c.tokens;
            return 0;
        } catch (e) { return 0; }
    },

    // Human label for a Currency enum value ("questPoint" -> "quest points").
    currencyLabel(currency) {
        try {
            const n = GameConstants.Currency[currency];
            if (n === 'questPoint') return 'quest points';
            if (n) return n.replace(/([A-Z])/g, ' $1').toLowerCase();
        } catch (e) { /* ignore */ }
        return 'coins';
    },

    // Which egg ITEM type can hatch `name` at the player's highest region?
    // hatchList[type][region] lists that region's natives for that type; an
    // egg placed now pools regions 0..highestRegion. Returns the ItemList key
    // (e.g. 'Fire_egg') or null. The EggItemType reverse map works for both
    // numeric and string enums, so this survives a future enum change.
    // Mystery_egg is excluded by policy: its pool is all common route/dungeon
    // spawns, so the egg is never worth the quest points.
    eggTypeFor(name, highest) {
        try {
            const hl = App.game.breeding.hatchList;
            for (const key in hl) {
                const eggName = GameConstants.EggItemType[key];
                if (!eggName) continue;
                if (eggName === 'Mystery_egg') continue;
                const byRegion = hl[key] || [];
                for (let r = 0; r <= highest && r < byRegion.length; r++) {
                    const list = byRegion[r];
                    if (list && list.indexOf(name) >= 0) return eggName;
                }
            }
        } catch (e) { this.logError(e, 'eggTypeFor'); }
        return null;
    },

    // Trigger every available STONE evolution for missing natives whose
    // prevolution is in the party (buying the stone if the bag is empty).
    // LEVEL evolutions need no action — they fire on level-up.
    // Pure side effect; the catch hunt for the prevolution lives in
    // dexSourceHuntGoal. Returns a blocker note when a stone evolution is
    // waiting on a shop or the wallet — the silent version of this was the
    // Nidoking wedge: Nidorino in the party, the Moon Stone shop not
    // stocked yet, and the blimp grounded on an invisible constraint.
    dexEvolvePass(dex) {
        const map = this.prevolutionMap();
        let note = null;
        for (const name of dex.missing) {
            for (const evo of (map[name] || [])) {
                if (!evo || evo.trigger !== EvoTrigger.STONE) continue;
                const base = evo.basePokemon;
                if (!base || !this.inParty(base)) continue;   // not in party — the catch hunt gets it
                const n = this.triggerStoneEvolution(base, evo, name);
                if (n && !note) note = n;
            }
        }
        return note;
    },

    // Returns a blocker note string when the evolution could NOT fire
    // (stone unobtainable), null otherwise.
    triggerStoneEvolution(base, evo, name) {
        const stoneName = GameConstants.StoneType[evo.stone];
        const item = ItemList[stoneName];
        if (!item) return null;
        let owned = 0;
        try { owned = player.itemList[stoneName](); } catch (e) { return null; }
        if (owned <= 0) {
            const stoneLabel = item.displayName || stoneName;
            try {
                if (typeof item.isAvailable === 'function' && !item.isAvailable()) {
                    return `${name} needs a ${stoneLabel} — no shop stocks it here yet`;
                }
                // QP reservation (see dexEggPass): a 2.5k-QP stone must
                // not outbid the 5k-QP kit (or a saving shop-Pokémon
                // target) for the shared quest-point purse.
                const hold = this.qpHoldReason();
                if (hold) {
                    return `${name} needs a ${stoneLabel} — ${hold}`;
                }
                if (!App.game.wallet.hasAmount(new Amount(item.totalPrice(1), item.currency))) {
                    return `${name} needs a ${stoneLabel} — ${this.fmt(item.totalPrice(1))} ${this.currencyLabel(item.currency)}, wallet holds ${this.fmt(this.walletFor(item.currency))}`;
                }
                item.buy(1);
                owned = player.itemList[stoneName]();
            } catch (e) { this.logError(e, 'buyStone'); return null; }
        }
        if (owned <= 0) return null;
        let p = null;
        try { p = App.game.party.getPokemonByName(base); } catch (e) { return null; }
        if (!p || typeof p.canUseStone !== 'function' || !p.canUseStone(evo.stone)) return null;
        try {
            // useStone -> EvolutionHandler.evolve returns whether the result was
            // SHINY, not whether it succeeded — a plain (non-shiny) evolution
            // returns false. canUseStone already passed the restrictions and the
            // evolved native is in an unlocked region, so the evolution fires;
            // consume the stone regardless (the game's own UI does the same).
            p.useStone(evo.stone);
            player.loseItem(stoneName, 1);
            this.logAction(`Used ${item.displayName || stoneName} — ${base} evolved into ${name}`);
        } catch (e) { this.logError(e, 'triggerStoneEvolution'); }
        return null;
    },

    // evolvedPokemon -> EvoData[] across the whole (static) Pokémon list.
    // Cached for the session. Powers the evolution + breeding source logic
    // without depending on PokemonLocations' userscript surface.
    prevolutionMap() {
        if (this._prevolutionMap) return this._prevolutionMap;
        const map = {};
        try {
            for (const p of pokemonList) {
                if (!p || !p.evolutions) continue;
                for (const evo of p.evolutions) {
                    if (!evo || !evo.evolvedPokemon) continue;
                    (map[evo.evolvedPokemon] = map[evo.evolvedPokemon] || []).push(evo);
                }
            }
        } catch (e) { this.logError(e, 'prevolutionMap'); }
        this._prevolutionMap = map;
        return map;
    },

    // baby -> adult. pokemonBabyPrevolutionMap maps adult -> baby (breeding an
    // adult produces its baby); inverted once so the hunt can ask "which adult
    // do I breed for this baby?".
    babyAdultMap() {
        if (this._babyAdultMap) return this._babyAdultMap;
        const m = {};
        try {
            for (const adult in pokemonBabyPrevolutionMap) {
                const baby = pokemonBabyPrevolutionMap[adult];
                if (baby && !m[baby]) m[baby] = adult;
            }
        } catch (e) { this.logError(e, 'babyAdultMap'); }
        this._babyAdultMap = m;
        return m;
    },

    // Pokémon name -> true if some underground trade deal revives it from a
    // fossil (a GenericDeal profit with an item cost). Cached. Fossils are dug
    // by the mine and revived by the hatchery (autoFossil); this only tells the
    // travel gate that a fossil native is still workable at home.
    fossilMap() {
        if (this._fossilMap) return this._fossilMap;
        const m = {};
        try {
            if (typeof GenericDeal !== 'undefined' && GenericDeal.list) {
                for (const shopId in GenericDeal.list) {
                    const raw = GenericDeal.list[shopId];
                    const deals = (typeof ko !== 'undefined' && ko.unwrap) ? (ko.unwrap(raw) || []) : (raw || []);
                    for (const deal of (deals || [])) {
                        const costs = deal.costs || [];
                        if (!costs.some((c) => c && c.item)) continue;   // not a trade deal
                        for (const profit of (deal.profits || [])) {
                            if (profit && profit.item && profit.item.name) m[profit.item.name] = true;
                        }
                    }
                }
            }
        } catch (e) { this.logError(e, 'fossilMap'); }
        this._fossilMap = m;
        return m;
    },

    inParty(name) {
        try { return !!App.game.party.getPokemonByName(name); } catch (e) { return false; }
    },

    // True while any missing native still has a WORKABLE source given the
    // current settings — an egg to buy/hatch, an in-party prevolution awaiting
    // its level/stone, a breeding adult, or a fossil the hatchery will revive.
    // While this holds, the blimp stays grounded even with no hunt goal: the
    // bot keeps playing at home (leveling prevolutions, earning QP) instead of
    // traveling with a gap it could still fill.
    dexSourcePending(dex) {
        const eggOn = this.settings.doEggHunt && this.settings.doHatchery;
        const evoOn = this.settings.doEvoHunt;
        const breedOn = this.settings.doHatchery;
        const evoMap = this.prevolutionMap();
        const babyMap = this.babyAdultMap();
        const fossils = this.fossilMap();
        let highest = 0;
        try { highest = player.highestRegion(); } catch (e) { /* ignore */ }
        // Eggs only hold the blimp while the hatchery is actually open —
        // a locked hatchery means no egg ever hatches, and waiting on one
        // would ground the bot forever.
        let breedingOpen = true;
        try { breedingOpen = App.game.breeding.canAccess(); } catch (e) { /* ignore */ }
        for (const name of dex.missing) {
            if (eggOn && breedingOpen && this.eggTypeFor(name, highest)) return true;
            for (const evo of (evoMap[name] || [])) {
                if (!evo || !evo.basePokemon || !this.inParty(evo.basePokemon)) continue;
                if (evo.trigger === EvoTrigger.LEVEL) return true;          // auto-levels in the party
                if (evo.trigger === EvoTrigger.STONE && evoOn) return true; // the bot triggers it
            }
            if (breedOn && babyMap[name] && this.inParty(babyMap[name])) return true;
            if (this.settings.doHatchery && fossils[name]) return true;        // mine + revive at home
        }
        return false;
    },

    // A missing native with no route/dungeon spawn of its own comes from an
    // evolution prevolution or a breeding adult. Hunt whichever source is
    // still missing or not in the party (route, then dungeon). The trigger /
    // breed side effects live in dexEvolvePass and the hatchery — this only
    // returns the catch goal.
    //
    // The source walk is TRANSITIVE (v0.6.4): a missing native's chain is
    // followed to the closest CATCHABLE ancestor. Nidoking has no route and
    // no dungeon — its chain is Nidorino (also uncatchable: no route, no
    // dungeon) -> Nidoran(M), which spawns on Kanto Route 3. Hunting only
    // the immediate prevolution left the walk empty and the native "hung"
    // on whatever route the grind defaulted to; now the goal names the
    // ancestor that actually fills the dex: "hunting Nidoran(M) -> Nidoking".
    // A chain link already IN the party stops the walk — that member's
    // level/stone/breed trigger resolves the native (dexSourcePending holds
    // the blimp; the egg/stone notes explain the wait).
    dexSourceHuntGoal(dex) {
        const evoMap = this.prevolutionMap();
        const babyMap = this.babyAdultMap();
        for (const name of dex.missing) {
            for (const src of this.sourceChain(name, evoMap, babyMap)) {
                if (this.inParty(src)) break;               // in party — trigger/level/breed handles it
                const g = this.huntSourceGoal(src);
                if (g) { g.via = 'pokedex'; g.huntName = src; g.evoFor = name; return g; }
            }
        }
        return null;
    },

    // name's source ancestors, closest first: prevolution chains followed
    // recursively, plus the breeding adult. Cycle-safe.
    sourceChain(name, evoMap, babyMap, seen) {
        seen = seen || new Set();
        if (seen.has(name)) return [];
        seen.add(name);
        const out = [];
        for (const evo of (evoMap[name] || [])) {
            if (!evo || !evo.basePokemon) continue;
            if (out.indexOf(evo.basePokemon) < 0) out.push(evo.basePokemon);
            for (const deeper of this.sourceChain(evo.basePokemon, evoMap, babyMap, seen)) {
                if (out.indexOf(deeper) < 0) out.push(deeper);
            }
        }
        if (babyMap[name] && out.indexOf(babyMap[name]) < 0) out.push(babyMap[name]);
        return out;
    },

    // Route, then dungeon, goal to CATCH a Pokémon (an evolution prevolution
    // or a breeding adult). Mirrors the dex hunt's own route/dungeon passes.
    huntSourceGoal(name) {
        const r = this.findRouteForPokemon(name);
        if (r) return { type: 'route', route: r.route, region: r.region };
        const map = this.dungeonSpawnMap();
        try {
            const poke = PokemonHelper.getPokemonByName(name);
            const key = poke && poke.id > 0 ? Math.floor(poke.id) : -1;
            for (const dName of (key >= 0 && map[key]) || []) {
                if (!this.dungeonInCurrentRegion(dName)) continue;
                if (this.dungeonResting(dName)) continue;   // just ran / skipped — other goals go first
                const g = this.dungeonGoalFor(dName);
                if (g) return g;
            }
        } catch (e) { /* ignore */ }
        return null;
    },

    // Cached dungeon → Pokémon spawn map (floor(id) → dungeon names).
    // allAvailablePokemon() walks every enemy table, so it is scanned at
    // most once a minute; the map powers the dex hunt's dungeon fallback.
    dungeonSpawnMap() {
        const now = Date.now();
        if (this.dungeonSpawnCache && now - this.dungeonSpawnCacheAt < 60 * GameConstants.SECOND) return this.dungeonSpawnCache;
        const map = {};
        try {
            for (const name in dungeonList) {
                const d = dungeonList[name];
                if (!d || typeof d.allAvailablePokemon !== 'function') continue;
                for (const pname of d.allAvailablePokemon() || []) {
                    try {
                        const poke = PokemonHelper.getPokemonByName(pname);
                        if (!poke || poke.id <= 0) continue;
                        const key = Math.floor(poke.id);
                        (map[key] = map[key] || []).push(name);
                    } catch (e) { /* ignore */ }
                }
            }
        } catch (e) { this.logError(e, 'dungeonSpawnMap'); }
        this.dungeonSpawnCache = map;
        this.dungeonSpawnCacheAt = now;
        return map;
    },

    // Could the bot actually chain to this dungeon from the CURRENT region?
    // Same-region dungeons qualify even while locked (the chain-walk covers
    // their town gates); so does any dungeon whose region can't be resolved
    // (conservative — keep the pre-gate behavior). Cross-region dens don't:
    // while the dex gate keeps the player home they are unreachable, and a
    // hunt goal pointing at one degrades into farming tokens for a dungeon
    // that can never start (the Ivysaur/Max Lair stall).
    dungeonInCurrentRegion(dName) {
        try {
            if (typeof GameConstants.getDungeonRegion === 'function') {
                const r = GameConstants.getDungeonRegion(dName);
                return r < 0 || r === this.c.region;
            }
        } catch (e) { /* ignore */ }
        return true;
    },

    // Is this den RESTING — the global run cooldown is active (a run just
    // started or ended) or this dungeon failed enough to be skipped? Both
    // the hunt's dungeon target and the quest yield respect it, so a rare
    // native can't spin the bot through immediate re-entries: a clearing
    // run resets the fail counter, so resting — not failures — is what
    // paces the retry.
    dungeonResting(dName) {
        const now = Date.now();
        return now < (this.dungeonCooldownUntil || 0) || now < (this.dungeonSkipUntil[dName] || 0);
    },

    // Shared dungeon targeting: start the dungeon when possible; otherwise
    // WALK ITS TOWN'S REQUIREMENTS so the chain stays actionable — Berry
    // Forest (Bill's Errand) needs 29 Route 29 kills in the Sevii
    // subregion, and a quest goal that only fires when the dungeon is
    // already startable used to fall through and let the bot drift. When
    // the town is ready but tokens are short, grind a route (captures
    // earn tokens). Used by quest goals and the gym-prep walker alike.
    dungeonGoalFor(dName, depth, visited) {
        if (!dName || !dungeonList[dName]) return null;
        try {
            if (DungeonRunner.canStartDungeon(dungeonList[dName])
                && Date.now() >= (this.dungeonSkipUntil[dName] || 0)) {
                return { type: 'dungeon', dungeon: dName };
            }
        } catch (e) { /* ignore */ }
        const townGoal = this.prepGoalFromTownName(dName, depth || 0, visited || new Set());
        if (townGoal) return townGoal;
        // The walk found no ACTIONABLE gate — but "town ready, tokens short"
        // and "town locked behind a gate the walker does not action" (a
        // quest-line step, an event) both land here. Only the first earns a
        // token farm: farming a den the player cannot ENTER yet is premature.
        // The Nidoking case: its den (Pinkan Mountain) chains through
        // Route 42/41 + Altering Cave down to Pattern Bush, whose own gate
        // is a Celio's Errand step, while its evolution source (Nidoran(M),
        // Route 3) sat one pass later. Return null so the caller falls
        // through to a closer source instead of grinding for a locked den.
        let runnable = true;
        try { runnable = dungeonList[dName].isUnlocked(); } catch (e) { /* keep the farm */ }
        if (!runnable) return null;
        // Town ready — the missing piece is tokens (or a failed-run skip):
        // grind the best route; every capture pays tokens.
        let cost = 0;
        try { cost = dungeonList[dName].tokenCost; } catch (e) { /* ignore */ }
        return { type: 'route', route: this.bestRoute(), region: this.c.region, tokenFarm: true, chainDungeon: dName, chainCost: cost };
    },

    // Progression-aware dungeon pick: run the LEAST-cleared unlocked
    // dungeon instead of always the region's first — re-running Viridian
    // Forest forever stalls the chain that needs, e.g., Rock Tunnel
    // (Route 8/12 access, Blue 4). Ties fall back to region order.
    findDungeon() {
        const candidates = [];
        const regionNames = (GameConstants.RegionDungeons && GameConstants.RegionDungeons[this.c.region]) || [];
        for (const name of regionNames) {
            const d = dungeonList[name];
            if (d && d.isUnlocked() && (!d.hasUnlockedBoss || d.hasUnlockedBoss())) candidates.push(name);
        }
        for (const name in dungeonList) {
            if (candidates.indexOf(name) >= 0) continue;
            const d = dungeonList[name];
            if (d && d.isUnlocked()) candidates.push(name);
        }
        let best = null;
        let bestCleared = Infinity;
        for (const name of candidates) {
            if (Date.now() < (this.dungeonSkipUntil[name] || 0)) continue;   // repeatedly failing — skip
            let cleared = 0;
            try { cleared = App.game.statistics.dungeonsCleared[GameConstants.getDungeonIndex(name)](); } catch (e) { cleared = 0; }
            if (cleared < bestCleared) { bestCleared = cleared; best = name; }
        }
        return best;
    },

    // Tokens the gym chain will need for its next dungeon entry (0 when
    // the chain is unlocked, has no dungeon in view, or the lookup fails).
    // Optional dungeon runs may only spend what is ABOVE this reserve.
    nextChainDungeonReserve() {
        try {
            const gym = this.findUpcomingGym();
            if (!gym) return 0;
            let unlocked = false;
            try { unlocked = gym.isUnlocked(); } catch (e) { return 0; }
            if (unlocked && this.gymAccessTown(gym)) return 0;
            const goal = this.findGymPrepGoal(gym, 0) || this.findTownPrepGoal(gym, 0);
            const dName = goal
                ? (goal.type === 'dungeon' ? goal.dungeon : goal.chainDungeon || null)
                : null;
            if (!dName || !dungeonList[dName]) return 0;
            return dungeonList[dName].tokenCost;
        } catch (e) { return 0; }
    },

    // Least-cleared dungeon that can actually START right now (tokens +
    // unlocked + boss). Diagnostics only — shown on the prep status line.
    // Tokens are EARNED by catching on routes, not by running dungeons
    // (a run spends them), so prep never farms dungeons for goals.
    findStartableDungeon(excludeName) {
        let best = null;
        let bestCleared = Infinity;
        for (const name in dungeonList) {
            if (name === excludeName) continue;
            const d = dungeonList[name];
            if (!d || typeof d.isUnlocked !== 'function' || !d.isUnlocked()) continue;
            if (d.hasUnlockedBoss && !d.hasUnlockedBoss()) continue;
            try { if (!DungeonRunner.canStartDungeon(d)) continue; } catch (e) { continue; }
            let cleared = 0;
            try { cleared = App.game.statistics.dungeonsCleared[GameConstants.getDungeonIndex(name)](); } catch (e) { /* ignore */ }
            if (cleared < bestCleared) { bestCleared = cleared; best = name; }
        }
        return best;
    },

    // Hardest ACCESSIBLE route the party can one-shot with a click. The old
    // QuestHelper.highestOneShotRoute scans route NUMBERS high-to-low, but
    // Kanto's high numbers (22-26) are the EASY early routes - a mid-game
    // party short-circuits onto Route 22 and camps there forever. Scan the
    // region's insertion list (≈ difficulty order, easiest first) backwards
    // and test against click attack - what the autoclicker actually deals
    // per hit - not the party's base attack stat.
    bestRoute() {
        return this.oneShotRoute(null, true);
    },

    // The one-shot scan behind bestRoute (v0.11.0 refactor): scan the
    // region's insertion list BACKWARDS for the hardest accessible route
    // whose HP fits in one click attack, with an optional per-route
    // filter. withFallback keeps bestRoute's behavior (stay on the
    // current route, else the easiest accessible); the gem variant
    // passes false so "no qualifying route" is null and the caller can
    // fall back to the unfiltered best.
    oneShotRoute(passesFilter, withFallback) {
        const region = this.c.region;
        try {
            const all = Routes.getRoutesByRegion(region) || [];
            const atk = Math.max(1, this.c.clickAttack || 0);
            for (let i = all.length - 1; i >= 0; i--) {
                const r = all[i];
                if (!r || !MapHelper.accessToRoute(r.number, region)) continue;
                if (passesFilter && !passesFilter(r)) continue;
                let hp = Infinity;
                try { hp = PokemonFactory.routeHealth(r.number, region); } catch (e) { /* ignore */ }
                if (hp < atk) return r.number;
            }
            if (!withFallback) return null;
            // Nothing one-shottable: stay on the current route (grinding
            // still progresses, just slower), else the easiest accessible.
            if (player.route && player.route > 0 && MapHelper.accessToRoute(player.route, region)) return player.route;
            for (const r of all) { if (r && MapHelper.accessToRoute(r.number, region)) return r.number; }
        } catch (e) { this.logError(e, 'oneShotRoute'); }
        return withFallback ? (player.route || 1) : null;
    },

    // The gem-grind route (v0.11.0): the hardest one-shottable route
    // whose spawns include a Pokémon of `type` — every win there pays
    // the gem quest's wallet (single-type spawns pay double). Water
    // spawns follow the game's rod gate (RouteHelper), same as
    // findRouteForPokemon. Null when no qualifying route exists — the
    // caller falls back to the unfiltered best.
    gemRoute(type) {
        return this.oneShotRoute((r) => this.routeHasType(r, type), false);
    },

    // Does the route spawn a Pokémon of `type`? Without the pokemonMap
    // global the filter is a no-op (true — the scan degrades to
    // bestRoute). Spawn arrays: land / headbutt / water (the same keys
    // findRouteForPokemon reads); water needs the rod unless the route
    // has no land spawns at all.
    routeHasType(r, type) {
        try {
            if (typeof pokemonMap === 'undefined') return true;
            const p = r.pokemon;
            if (!p) return false;
            const land = p.land || [];
            const names = land.concat(p.headbutt || []);
            if (this.hasFishingRod() || land.length === 0) {
                names.push(...(p.water || []));
            }
            return names.some((n) => {
                const pk = pokemonMap[n];
                return !!(pk && pk.type && pk.type.indexOf(type) >= 0);
            });
        } catch (e) { return true; }
    },

    // The default grind's route: the gem quest's type route when one is
    // active (doGems on, gems accessible, a qualifying route exists),
    // else the plain bestRoute. Prep/token-farm/chain goals keep
    // bestRoute — only the pure grind follows the gem quest.
    grindRoute() {
        try {
            if (this.settings.doGems) {
                const q = this.activeGainGemsQuest();
                if (q) {
                    const r = this.gemRoute(q.type);
                    if (r !== null && r !== undefined) return r;
                }
            }
        } catch (e) { this.logError(e, 'grindRoute'); }
        return this.bestRoute();
    },

    /* ======================================================= actions ==== */

    challengeGym(gym) {
        this.pendingGym = { gym };
        this.setAutoDungeon(false);
        this.setAutoGym(false);
        this.setAutoClick(true);
        try {
            GymRunner.startGym(gym);
            this.logAction(`Challenging ${gym.leaderName}'s Gym`);
        } catch (e) {
            this.logError(e, 'challengeGym');
            this.pendingGym = null;
        }
    },

    startDungeonRun(dName) {
        const dungeon = dungeonList[dName];
        if (!dungeon) return;
        this.activeDungeonName = dName;
        this.dungeonRunActive = true;
        this.dungeonEntered = false;
        this.dungeonRunChain = !!(this.goal && this.goal.via === 'gym-prep');
        this.dungeonStartedAt = Date.now();
        this.dungeonRunSig = null;              // re-arm the frozen-run window
        this.dungeonRunMovedAt = Date.now();
        try { this.dungeonClearsAtStart = App.game.statistics.dungeonsCleared[GameConstants.getDungeonIndex(dName)](); } catch (e) { this.dungeonClearsAtStart = 0; }
        this.dungeonCooldownUntil = Date.now() + (this.settings.dungeonInterval || 180) * GameConstants.SECOND;
        try {
            if (this.c.guidesHired) {
                // Guides explore automatically; the bot starts the run and clicks battles
                this.setAutoClick(true);
                DungeonRunner.initializeDungeon(dungeon);
            } else {
                // Enhanced Auto Clicker initializes + pathfinds the dungeon
                this.setAutoGym(false);
                this.setAutoDungeon(true);
                this.setAutoClick(true);
            }
            this.logAction(`Running the ${dName} dungeon`);
        } catch (e) {
            this.logError(e, 'startDungeonRun');
        }
    },

    travel() {
        this.travelCooldownUntil = Date.now() + 10 * GameConstants.SECOND;
        try {
            MapHelper.travelToNextRegion();
            const nextName = this.regionName(player.region);
            this.notify('success', 'Region unlocked', `Traveled to <b>${nextName}</b>!`);
            this.logAction(`Traveled to ${nextName}`);
        } catch (e) {
            this.logError(e, 'travel');
        }
    },

    /* ==================================================== tracking ======= */

    trackGym(gs) {
        // Gym-repeat sessions: EAC's auto-gym loops the gym internally —
        // gs stays 'gym' between wins and pendingGym tracking doesn't
        // apply. Watch the session instead: a batch of GAMEPLAYBOT_GYM_
        // REPEAT_BATCH wins (or an exhausted achievement pool) releases
        // the session so the bot's other goals get their windows; an
        // unexpected end (a loss, a manual stop) paces the retry like a
        // progression gym.
        if (this.gymRepeatActive) {
            if (gs === GameConstants.GameState.gym) {
                this.gymRepeatEntered = true;
                let clearsNow = null;
                try { clearsNow = this.gymRepeatGym ? this.gymRepeatGym.clears() : null; } catch (e) { /* ignore */ }
                const gained = clearsNow !== null ? clearsNow - (this.gymRepeatWinsAtStart || 0) : 0;
                const exhausted = clearsNow !== null && clearsNow >= GameConstants.ACHIEVEMENT_DEFEAT_GYM_VALUES[2];
                if (exhausted || gained >= GAMEPLAYBOT_GYM_REPEAT_BATCH) {
                    this.logAction(`Repeat batch done (${clearsNow} clears on ${this.gymRepeatGym ? this.gymRepeatGym.town : '?'}) — re-evaluating goals`);
                    this.gymRepeatActive = false;
                    this.gymRepeatEntered = false;
                    this.setAutoGym(false);      // the in-flight run ends naturally
                }
                return;
            }
            if (this.gymRepeatEntered) {
                // The session ended without the bot ending it (lost /
                // manual stop): pace the retry so the bot grinds instead
                // of re-arming straight into another loss.
                const g = this.gymRepeatGym;
                this.gymRepeatActive = false;
                this.gymRepeatEntered = false;
                if (g) {
                    this.gymCooldown[g.town] = Date.now() + 30 * GameConstants.SECOND;
                    this.logAction(`Repeat session on ${g.town} ended — grinding to get stronger`);
                }
                this.setAutoGym(false);
                return;
            }
            return;                             // still arming — EAC hasn't entered
        }

        const pg = this.pendingGym;
        if (!pg) return;
        if (gs === GameConstants.GameState.gym) return;   // still battling

        // Gym battle ended — did we earn the badge?
        let won = false;
        try { won = App.game.badgeCase.hasBadge(pg.gym.badgeReward); } catch (e) { /* ignore */ }
        if (won) {
            this.notify('success', 'Gym cleared', `Defeated <b>${pg.gym.leaderName}</b>!`);
            this.logAction(`Cleared ${pg.gym.leaderName}'s Gym`);
        } else {
            this.gymCooldown[pg.gym.town] = Date.now() + 30 * GameConstants.SECOND;
            this.notify('warning', 'Gym failed', `Could not defeat <b>${pg.gym.leaderName}</b>. Grinding to get stronger.`);
            this.logAction(`Lost to ${pg.gym.leaderName} — grinding`);
        }
        this.pendingGym = null;
    },

    trackDungeon(gs) {
        if (!this.dungeonRunActive) return;
        const now = Date.now();
        if (gs === GameConstants.GameState.dungeon) {
            this.dungeonEntered = true;
            // The dungeon timer only advances when the player MOVES, so a
            // stalled run (frozen pathfinding, hung catch animation) never
            // ends by itself and the bot would hold it forever. Two exits:
            //   • FROZEN — the run's signature (timer + encounters +
            //     chests) hasn't changed for FROZEN_WINDOW and nothing is
            //     being fought: EAC's pathfinding hung. Exit NOW instead
            //     of paying the 300s cap every time (the Viridian Forest
            //     wedge: five minutes of staring at a 59s timer).
            //   • CAP — the wall-clock backstop for a slow-but-moving run.
            // Both force the exit like a manual leave; the cooldown and
            // the fail counter then pace the retry while other goals —
            // and the quests that pay them — grind in the meantime.
            if (this.dungeonFrozenExit(now) || now - this.dungeonStartedAt > 300 * GameConstants.SECOND) {
                let tl = -1;
                try { tl = Math.round(DungeonRunner.timeLeft() / 1000); } catch (e) { /* ignore */ }
                this.logAction(`${this.activeDungeonName} run stalled (${tl}s left) — forcing exit`);
                try {
                    DungeonRunner.dungeonFinished(true);
                    DungeonRunner.fighting(false);
                    DungeonRunner.fightingBoss(false);
                    DungeonRunner.returnToTown();
                    DungeonGuides.endDungeon();
                } catch (e) { this.logError(e, 'dungeonStall'); }
                // End-of-run bookkeeping HERE, not only in the run-end
                // branch: the tick reads the game state ONCE at the top,
                // so executeGoal still sees gs === dungeon this tick and
                // re-arms EAC (the dungeon-case branch) before the state
                // can leave — the run-end branch never fired, the fail
                // counter never grew, and the skip never kicked in (the
                // endless Viridian Forest exit → re-enter loop). Charge
                // the cooldown, count the fail (2 straight → 10-min skip),
                // pace the retry, and clear the tracking state NOW. The
                // force-exit marker below stops executeGoal re-arming EAC
                // during the transition, so the state can actually leave.
                const fxName = this.activeDungeonName;
                const fxChain = this.dungeonRunChain;
                this.dungeonRunActive = false;
                this.activeDungeonName = null;
                this.dungeonCooldownUntil = now + (this.settings.dungeonInterval || 180) * GameConstants.SECOND;
                this.dungeonRetryUntil = now + 30 * GameConstants.SECOND;
                this.noteDungeonFail(fxName);
                this.setAutoDungeon(false);
                this.dungeonForceExitAt = now;
                this.dungeonRunSig = null;              // re-arm the frozen window
                this.dungeonRunMovedAt = now;
                if (fxChain) {
                    this.chainRetryUntil = now + 30 * GameConstants.SECOND;
                    this.logAction(`${fxName} run stalled — retrying in ~30s`);
                } else {
                    this.logAction(`${fxName} run failed — retrying after cooldown`);
                }
                this.notify('warning', 'Dungeon failed', `Could not complete <b>${fxName}</b> — grinding before the next attempt.`);
            }
            return;   // still running
        }
        const dName = this.activeDungeonName;
        if (!this.dungeonEntered) {
            // The game state never became `dungeon`: EAC had a grace window
            // to initialize (and the bot held position in the dungeon town)
            // and could not enter — guides conflict, affordability check,
            // or a failed handoff. Do NOT charge the long run cooldown for
            // a start that never happened; retry shortly and say so.
            if (now - this.dungeonStartedAt < 15 * GameConstants.SECOND) return;   // still entering
            this.dungeonRunActive = false;
            this.activeDungeonName = null;
            this.dungeonRetryUntil = now + 15 * GameConstants.SECOND;
            this.setAutoDungeon(false);
            this.noteDungeonFail(dName);
            // Why couldn't it start? Spell out EAC's gate that declined.
            let why = 'unknown';
            try {
                const ec = this.EC;
                if (App.game.gameState !== GameConstants.GameState.town) why = 'game state not town';
                else if (!(player.town instanceof DungeonTown)) why = 'town has no dungeon';
                else if (typeof DungeonGuides !== 'undefined' && DungeonGuides.hired()) why = 'guides hired';
                else if (ec && typeof ec.canStartAutoDungeon === 'function' && !ec.canStartAutoDungeon()) why = 'EAC gate: locked or unaffordable';
                else why = 'EAC accepted but never entered';
            } catch (e) { /* ignore */ }
            this.prepDiag = `${dName} start never took (${why}) — retrying`;
            this.logAction(`${dName} never started (${why}) — retrying in 15s`);
            return;
        }
        // Real run ended — win or loss? (clears only increment on a win)
        let cleared = 0;
        try { cleared = App.game.statistics.dungeonsCleared[GameConstants.getDungeonIndex(dName)](); } catch (e) { /* ignore */ }
        this.dungeonRunActive = false;
        this.activeDungeonName = null;
        this.dungeonCooldownUntil = now + (this.settings.dungeonInterval || 180) * GameConstants.SECOND;
        this.setAutoDungeon(false);
        if (cleared > this.dungeonClearsAtStart) {
            this.chainRetryUntil = 0;   // chain continues: next link runs when affordable
            this.dungeonFails[dName] = 0;
            delete this.dungeonSkipUntil[dName];
            this.notify('success', 'Dungeon cleared', `Completed <b>${dName}</b> — ${cleared} clear${cleared === 1 ? '' : 's'} so far.`);
            this.logAction(`Cleared ${dName} dungeon (${cleared} total)`);
        } else {
            this.noteDungeonFail(dName);
            if (this.dungeonRunChain) {
                // Lost a CHAIN run: retry soon (30s pacing) instead of
                // charging the long optional-run cooldown — the chain
                // should visibly keep working toward the gym.
                this.chainRetryUntil = now + 30 * GameConstants.SECOND;
                this.logAction(`${dName} run failed — retrying in ~30s`);
            } else {
                this.logAction(`${dName} run failed — retrying after cooldown`);
            }
            this.notify('warning', 'Dungeon failed', `Could not complete <b>${dName}</b> — grinding before the next attempt.`);
        }
    },

    // Record a failed (or never-started) dungeon run. After 2 consecutive
    // failures the dungeon is SKIPPED for 10 minutes so a stubborn one
    // (stuck pathfinding, unwinnable boss) can't loop the bot forever —
    // the Rock Tunnel / Rocket Game Corner wedges. Any clear resets it.
    noteDungeonFail(dName) {
        if (!dName) return;
        const fails = (this.dungeonFails[dName] || 0) + 1;
        this.dungeonFails[dName] = fails;
        if (fails >= 2) {
            this.dungeonSkipUntil[dName] = Date.now() + 10 * 60 * GameConstants.SECOND;
            this.notify('warning', 'Dungeon skipped', `<b>${dName}</b> failed ${fails} times — skipping it for 10 minutes and doing something else.`);
            this.logAction(`${dName} failed ${fails}× — skipped for 10 min`);
        }
    },

    // True when the active run's signature (timeLeft + encounters +
    // chests) has been unchanged for FROZEN_WINDOW and no battle or catch
    // is in flight — EAC's pathfinding hung and the run will never move.
    // A moving run (or a live battle, whose clicks may be slow but alive)
    // resets the window every tick; the 300s cap in trackDungeon stays
    // as the backstop for battles that hang instead.
    dungeonFrozenExit(now) {
        const FROZEN_WINDOW = 60 * GameConstants.SECOND;
        try {
            let inBattle = false;
            try { inBattle = DungeonRunner.fighting() || DungeonBattle.catching(); } catch (e) { /* ignore */ }
            const sig = `${DungeonRunner.timeLeft()}|${DungeonRunner.encountersWon()}|${DungeonRunner.chestsOpened()}`;
            if (inBattle || sig !== this.dungeonRunSig) {
                this.dungeonRunSig = sig;
                this.dungeonRunMovedAt = now;
                return false;
            }
            return now - (this.dungeonRunMovedAt || now) >= FROZEN_WINDOW;
        } catch (e) { return false; }
    },

    trackTempBattle(gs) {
        const pb = this.pendingTempBattle;
        if (!pb) return;
        if (gs === GameConstants.GameState.temporaryBattle) return;   // still battling

        // Trainer battle ended — did we win?
        let beaten = 0;
        try { beaten = App.game.statistics.temporaryBattleDefeated[GameConstants.getTemporaryBattlesIndex(pb.name)](); } catch (e) { /* ignore */ }
        const label = this.battleLabel(pb);
        if (beaten > 0) {
            this.tempBattleLosses[pb.name] = 0;
            this.notify('success', 'Trainer defeated', `Beat <b>${label}</b>!`);
            this.logAction(`Defeated ${label}`);
        } else {
            this.tempBattleLosses[pb.name] = (this.tempBattleLosses[pb.name] || 0) + 1;
            const cdSec = Math.min(600, 60 * this.tempBattleLosses[pb.name]);
            this.tempBattleCooldown[pb.name] = Date.now() + cdSec * GameConstants.SECOND;
            this.notify('warning', 'Trainer battle lost', `Could not defeat <b>${label}</b> in time — grinding to get stronger.`);
            this.logAction(`Lost to ${label} — retrying in ${cdSec}s`);
        }
        this.pendingTempBattle = null;
    },

    /* ===================================================== shopping ====== */

    maybeShop() {
        // Key items keep top QP priority (the Explorer Kit is never
        // blocked by a shop-Pokémon target), then the savings pass buys
        // its target at the earliest moment of the tick, and the ball
        // spenders run on what's left — each respecting the pending
        // target's reserve (shopMonSpendable).
        if (this.settings.doKeyItems) this.buyKeyItems();
        this.shopPokemonPass();
        // Gems: a separate currency family — no reserve interplay with the
        // money/QP savings above. Deals + type upgrades (doGems) spend the
        // per-type wallets; the wallet/gem-quest note runs regardless.
        this.gemPass();
        // The Poké Ball baseline (100 money) — catching drives attack,
        // tokens, EVs, the dex and quests, and the rotation throws these
        // by default. Premium balls are QUEST-driven only (buyQuestBalls):
        // a 500-money Great Ball per throw drained the wallet the Oak
        // Item levels (50k) and the stone/egg QP economy both need, and a
        // reward Master Ball is too precious to spend on routine captures.
        this.buyBall(GameConstants.Pokeball.Pokeball, ItemList.Pokeball, this.settings.ballKeep, this.settings.ballBatch);
        this.buyQuestBalls();
        if (this.settings.doCatchFilters) this.manageCatchFilters();
    },

    // Item.buy is all-or-nothing, so halve the wanted amount until the wallet
    // covers it (keeps early-game shopping working with little money).
    // Shop-Pokémon savings: the budget is normally the SURPLUS (wallet −
    // the pending target's price in this currency), but a critically low
    // stock ignores the reserve — see GAMEPLAYBOT_BALL_URGENT.
    buyBall(ballType, item, keep, batch) {
        if (!item) return;
        let count;
        try { count = this.getBallCount(ballType); } catch (e) { return; }
        if (count >= keep) return;
        let want = Math.min(batch, keep - count);
        try {
            const budget = count < GAMEPLAYBOT_BALL_URGENT
                ? this.walletAmount(item.currency)
                : this.shopMonSpendable(item.currency);
            while (want > 0 && budget < item.totalPrice(want)) {
                want = Math.floor(want / 2);
            }
            if (want > 0) item.buy(want);
        } catch (e) {
            this.logError(e, 'buyBall');
        }
    },

    // True while the Explorer Kit is the quest-point pipeline's first
    // claim: the bot is set to auto-buy key items and the kit is unowned.
    // The egg and stone passes consult this and HOLD their QP spending —
    // a 1000-QP egg refill every time the wallet passes it would
    // otherwise starve the 5000-QP kit (and the Underground / auto-miner
    // it unlocks) forever. buyKeyItems runs earlier in the same tick, so
    // the moment the wallet reaches 5000 the kit is bought and the hold
    // lifts by itself.
    kitPending() {
        if (!this.settings.doKeyItems) return false;
        try { return !App.game.keyItems.hasKeyItem(KeyItemType.Explorer_kit); } catch (e) { return false; }
    },

    // Key items (Dungeon Ticket, Explorer Kit, Event Calendar, ...) cost quest
    // points and gate much of the progression — buy them as soon as affordable.
    // The EXPLORER KIT goes first: it unlocks the Underground (the mine and
    // the auto-miner), its 5000 QP is the priciest of the three, and QP is a
    // shared purse with the egg/stone pipeline — claiming it first every
    // tick (shopping runs before the supply passes) plus the kitPending
    // hold on eggs/stones keeps it from being starved.
    buyKeyItems() {
        let items;
        try {
            items = Object.values(ItemList).filter((i) => i && i.constructor.name === 'BuyKeyItem');
        } catch (e) { return; }
        try {
            const kit = items.find((i) => i.item === KeyItemType.Explorer_kit);
            if (kit) {
                items.splice(items.indexOf(kit), 1);
                items.unshift(kit);
            }
        } catch (e) { /* keep ItemList order */ }
        for (const item of items) {
            try {
                if (item.isSoldOut()) continue;
                if (App.game.wallet.hasAmount(new Amount(item.totalPrice(1), item.currency))) {
                    item.buy(1);
                    this.logAction(`Bought ${item.displayName || item.name}`);
                }
            } catch (e) { this.logError(e, 'buyKeyItems'); }
        }
    },

    // BuyPokeballsQuest requests a specific ball type — restock that too.
    // This is now the ONLY source of premium balls: Great/Ultra/Master are
    // bought (and the rotation throws them) only while a begun quest asks
    // for that type, so the wallet stays for Oak Items and key items.
    // The quest counts CUMULATIVE purchases since it began — stock already
    // in the bag does NOT count — so buy the quest's REMAINING need, not up
    // to the stock floor: a bag already full of Great Balls when the quest
    // begins (v0.6.9's unconditional stocking) would otherwise skip buying
    // forever and leave the quest stuck at 0 progress.
    buyQuestBalls() {
        for (const q of this.c.quests) {
            if (q.constructor.name !== 'BuyPokeballsQuest') continue;
            const ballValue = q.pokeball;
            if (ballValue === undefined || ballValue === GameConstants.Pokeball.Pokeball) continue;
            const item = ItemList[GameConstants.Pokeball[ballValue]];
            if (!item) continue;
            try {
                const init = q.initial ? q.initial() : null;
                const bought = init === null ? 0 : (q.focus ? q.focus() : 0) - init;
                const remaining = Math.max(0, q.amount - bought);
                if (remaining <= 0) continue;
                let want = Math.min(this.settings.ballBatch, remaining);
                // Shop-Pokémon savings: the quest's ball runs on the
                // surplus (wallet − the pending target's reserve) —
                // quests are cumulative and patient, the target isn't.
                const budget = this.shopMonSpendable(item.currency);
                while (want > 0 && budget < item.totalPrice(want)) {
                    want = Math.floor(want / 2);
                }
                if (want > 0) {
                    item.buy(want);
                    this.logAction(`Buying ${want.toLocaleString('en-US')} ${item.displayName || item.name} for the quest`);
                }
            } catch (e) { this.logError(e, 'buyQuestBalls'); }
        }
    },

    /* ============================================ shop Pokémon savings === */

    // Live wallet amount for a currency (walletFor reads the one-tick-old
    // state cache; the shopping passes need the current numbers).
    walletAmount(currency) {
        try {
            const w = App.game.wallet.currencies[currency];
            return w ? w() : 0;
        } catch (e) { return 0; }
    },

    // The shop-Pokémon target (v0.10.0): the CHEAPEST available,
    // not-yet-owned PokemonItem priced in money or quest points —
    // Deoxys (Clone) / Magikarp Brown Stripes (100 QP) → the 1k–5k QP
    // Celadon/One-Island line → Magikarp (50k money). Location is no
    // object (Item.buy has no town check — the key-items precedent)
    // and an early out-of-region purchase feeds the dex just the same.
    // One target at a time: buying it releases the reserve and the next
    // tick picks the next. Excluded: unpriced Pinkan forms (berry
    // deals), exotic currencies (backlog), owned Pokémon.
    shopMonCandidates() {
        const out = [];
        let items;
        try { items = Object.values(ItemList); } catch (e) { return out; }
        try {
            const money = GameConstants.Currency.money;
            const qp = GameConstants.Currency.questPoint;
            for (const item of items) {
                try {
                    if (!item || item.constructor.name !== 'PokemonItem') continue;
                    if (!isFinite(item.basePrice)) continue;
                    if (item.currency !== money && item.currency !== qp) continue;
                    if (typeof item.isAvailable === 'function' && !item.isAvailable()) continue;
                    if (App.game.party.alreadyCaughtPokemonByName(item.type)) continue;
                    out.push(item);
                } catch (e) { /* per-item */ }
            }
        } catch (e) { this.logError(e, 'shopMonCandidates'); }
        // Cheapest first (ties keep ItemList order — a stable sort).
        // Cross-currency numeric order is a heuristic: cheap QP wins
        // come before the money savings run, which is the fun order.
        out.sort((a, b) => a.basePrice - b.basePrice);
        return out;
    },

    shopMonTarget() {
        const c = this.shopMonCandidates();
        return c.length ? c[0] : null;
    },

    // The pending target's price in a given currency (0 when no target
    // uses that currency). It's a RESERVE: every same-currency spender
    // runs on wallet − reserve, so the target — the only unconstrained
    // claimant — always completes first.
    shopMonReserve(currency) {
        if (!this.settings.doShopPokemon) return 0;
        try {
            const t = this.shopMonTarget();
            if (!t || t.currency !== currency) return 0;
            return t.totalPrice(1);
        } catch (e) { return 0; }
    },

    // What the NON-target spenders may use in a currency right now.
    shopMonSpendable(currency) {
        return Math.max(0, this.walletAmount(currency) - this.shopMonReserve(currency));
    },

    // The egg/stone pipeline's hold (see dexEggPass / buyStone): the Kit
    // first, then a pending QP shop-Pokémon target — a 1000-QP egg
    // refill every time the wallet passes it starves the claim it
    // precedes, the same way it starved the kit. Returns the Log Book
    // reason or null.
    qpHoldReason() {
        if (this.kitPending()) return 'the Explorer Kit (5000 quest points) comes first';
        if (this.settings.doShopPokemon) {
            try {
                const t = this.shopMonTarget();
                if (t && t.currency === GameConstants.Currency.questPoint) {
                    return `the shop Pokémon target (${t.displayName || t.name}) comes first`;
                }
            } catch (e) { /* ignore */ }
        }
        return null;
    },

    // The shop-Pokémon savings pass (v0.10.0): pick the cheapest
    // available, not-yet-owned money/QP shop Pokémon; buy it the moment
    // the wallet covers it; otherwise report the saving. Buying ONE
    // adds it to the party (a dex entry) and — while it has Pokérus —
    // 1000 effort points, so each is bought once (EV top-up and shiny
    // hunts are backlog). The target's price reserves its currency for
    // the whole tick's spending (see shopMonReserve).
    shopPokemonPass() {
        if (!this.settings.doShopPokemon) { this.setShopMonDiag(null); return; }
        let target;
        try { target = this.shopMonTarget(); } catch (e) { this.logError(e, 'shopPokemonPass'); }
        if (!target) {
            if (!this.shopMonDoneLogged) {
                this.shopMonDoneLogged = true;
                this.logAction('Shop: every shop Pokémon is owned');
            }
            this.setShopMonDiag(null);
            return;
        }
        const label = target.displayName || target.name;
        try {
            const price = target.totalPrice(1);
            if (App.game.wallet.hasAmount(new Amount(price, target.currency))) {
                target.buy(1);
                this.logAction(`Bought ${label} — added to the party`);
                this.notify('success', 'Shop Pokémon', `Bought <b>${label}</b> from the shop — it joins the party.`);
                return;
            }
            const cur = target.currency === GameConstants.Currency.money ? '$' : 'QP';
            this.setShopMonDiag(`saving ${label} ${this.fmt(this.walletAmount(target.currency))}/${this.fmt(price)} ${cur}`);
        } catch (e) { this.logError(e, 'shopPokemonPass'); }
    },

    // Overlay state + a Log Book entry when the shop-Pokémon saving state
    // CHANGES (throttled like the mine's and the farm's — a persistent
    // goal should not spam the stream).
    setShopMonDiag(diag) {
        this.shopMonDiag = diag;
        if (diag === this.lastShopMonDiag) return;
        this.lastShopMonDiag = diag;
        const now = Date.now();
        if (!this.lastShopMonDiagAt || now - this.lastShopMonDiagAt >= 5 * GameConstants.MINUTE) {
            this.lastShopMonDiagAt = now;
            this.logAction(`Shop: ${diag}`);
        }
    },

    /* ============================================================ gems === */

    // The gem pipeline (v0.11.0): the Gem Case (Earth Badge) opens 18
    // per-type wallets — every battle win pays the defeated Pokémon's
    // type (×2 single-type), Chaos Cavern plates sell for type gems,
    // and the sinks are gem DEALS (flutes, Mega Stones, Silvally forms,
    // the Deoxys/Magikarp gem deals) and type UPGRADES (+0.1 matchup
    // multiplier per level, max 10, (level+1)×500 gems of that type).
    // Deals buy first, upgrades mop up the rest; a gem quest steers the
    // default grind to routes that actually pay its type. The wallet
    // note runs even with doGems off — seeing is free.
    gemPass() {
        let gems;
        try { gems = App.game.gems; } catch (e) { gems = null; }
        if (!gems) { this.setGemDiag(null); return; }
        let open = false;
        try { open = !!(gems.canAccess && gems.canAccess()); } catch (e) { open = false; }

        // One-time unlock note (the Earth Badge grants the Gem Case).
        if (open && !this.gemUnlockedLogged) {
            this.gemUnlockedLogged = true;
            this.logAction('Gems unlocked — the Gem Case is open (Earth Badge): gem deals, type upgrades and gem quests go live');
        }

        // The spenders only run with the Gem Case open — locked wallets
        // are all zero (gainGems no-ops without it), so the passes would
        // be dead weight. The disableGems challenge pauses them too.
        if (this.settings.doGems && open) {
            try {
                const chal = App.game.challenges;
                const gemsOff = !!(chal && chal.list && chal.list.disableGems && chal.list.disableGems.active());
                if (!gemsOff) {
                    this.gemDealPass();
                    this.gemUpgradePass();
                }
            } catch (e) { this.logError(e, 'gemPass'); }
        }

        this.setGemDiag(this.gemDiagText(gems));
    },

    // The goal-line gem note: the active gem quest's progress while one
    // drives the grind, else the wallet summary (total + the top three
    // types), plus a note while flutes burn gems (flutes consume gems
    // continuously — a burning flute is part of the gem economy).
    gemDiagText(gems) {
        try {
            if (!gems.canAccess || !gems.canAccess()) return null;
            let text = null;
            const q = this.settings.doGems ? this.activeGainGemsQuest() : null;
            if (q) {
                const p = this.gainGemsProgress(q);
                text = `gem quest ${this.gemTypeName(q.type)} ${this.fmt(p.done)}/${this.fmt(p.amount)}`;
            } else {
                let total = 0;
                const top = [];
                const nTypes = this.gemNTypes(gems);
                for (let t = 0; t < nTypes; t++) {
                    let amt = 0;
                    try { amt = gems.gemWallet[t] ? gems.gemWallet[t]() : 0; } catch (e) { /* ignore */ }
                    total += amt;
                    if (amt > 0) top.push([this.gemTypeName(t), amt]);
                }
                top.sort((a, b) => b[1] - a[1]);
                const tops = top.slice(0, 3).map((pair) => `${pair[0]} ${this.fmt(pair[1])}`).join(', ');
                text = `${this.fmt(total)} total${tops ? ` · top ${tops}` : ''}`;
            }
            try {
                if (typeof FluteEffectRunner !== 'undefined' && FluteEffectRunner.numActiveFlutes) {
                    const n = FluteEffectRunner.numActiveFlutes();
                    if (n > 0) text += ` · ${n} flute${n > 1 ? 's' : ''} burning`;
                }
            } catch (e) { /* ignore */ }
            return text;
        } catch (e) { return null; }
    },

    // Gem deals: every shop's affordable deal buys this tick (the plan's
    // "buy all affordable" — per-type wallets mean a deal only fires when
    // that type is saturated). Two gates: the HEAT badge (GemDeals.use
    // notifies without it — calling un-gated would spam a notification
    // every tick) and the disableGems challenge (checked in gemPass for
    // both passes — the same rule canBuyGemUpgrade applies to upgrades).
    // The Deoxys/Magikarp-Brown-Stripes deals self-retire once the QP
    // shop versions are owned (same PokemonItem → sold out).
    gemDealPass() {
        try {
            if (typeof GemDeals === 'undefined' || typeof GameConstants.GemShops === 'undefined') return;
            if (typeof BadgeEnums === 'undefined') return;
            try { if (!App.game.badgeCase.hasBadge(BadgeEnums.Heat)) return; } catch (e) { return; }
            const shops = Object.values(GameConstants.GemShops).filter((v) => typeof v === 'number');
            for (const shop of shops) {
                const deals = GemDeals.getDeals(shop) || [];
                for (let i = 0; i < deals.length; i++) {
                    const deal = deals[i];
                    if (!deal || !deal.item || !deal.item.itemType) continue;
                    if (!GemDeals.canUse(shop, i)) continue;
                    const label = deal.item.itemType.displayName || deal.item.itemType.name || 'deal';
                    GemDeals.use(shop, i, 1);
                    const cost = this.gemDealCostText(deal);
                    this.logAction(`Gems: traded ${cost} for ${label}`);
                    this.notify('success', 'Gem deal', `Traded <b>${cost}</b> for <b>${label}</b>.`);
                }
            }
        } catch (e) { this.logError(e, 'gemDealPass'); }
    },

    gemDealCostText(deal) {
        try {
            return (deal.gems || []).map((g) => `${this.fmt(g.amount)} ${this.gemTypeName(g.gemType)} gems`).join(' + ');
        } catch (e) { return 'gems'; }
    },

    // Type upgrades: +0.1 to the ATTACKER type's matchup multiplier per
    // level (TypeHelper.getAttackModifier), max 10, cost (level+1)×500
    // gems of THAT type. Every valid column (present in the type matrix,
    // Gems.isValidUpgrade) buys one level per tick while its wallet
    // covers the next — cheapest levels first by construction. Deals ran
    // first this tick, so upgrades spend the remainder (the accepted
    // trade: a level can dip a wallet a hair below a pending mega-deal,
    // deferring it one tick). A column maxing out logs once.
    gemUpgradePass() {
        try {
            const gems = App.game.gems;
            const nTypes = this.gemNTypes(gems);
            const nEffects = (gems.constructor && gems.constructor.nEffects) || 4;
            for (let t = 0; t < nTypes; t++) {
                for (let e = 0; e < nEffects; e++) {
                    try {
                        if (!gems.isValidUpgrade(t, e)) continue;
                        if (gems.hasMaxUpgrade(t, e)) continue;
                        if (!gems.canBuyGemUpgrade(t, e)) continue;
                        gems.buyGemUpgrade(t, e);
                        if (gems.hasMaxUpgrade(t, e)) {
                            const key = `${t}:${e}`;
                            if (!this.gemMaxLogged[key]) {
                                this.gemMaxLogged[key] = true;
                                this.logAction(`Gems: ${this.gemTypeName(t)} ${this.gemEffectName(e)} upgrades maxed (10 levels)`);
                            }
                        }
                    } catch (e2) { /* per-column */ }
                }
            }
        } catch (e) { this.logError(e, 'gemUpgradePass'); }
    },

    // The GainGemsQuest steering the gem grind: the active quest line's
    // current quest AND the random list, highest completion ratio first
    // (ties → most remaining) — the berry-selection pattern. Null when
    // gems are locked (gainGems no-ops without the Gem Case) or no gem
    // quest is in progress: the default grind keeps its bestRoute.
    activeGainGemsQuest() {
        let gems;
        try { gems = App.game.gems; } catch (e) { return null; }
        try { if (!gems.canAccess || !gems.canAccess()) return null; } catch (e) { return null; }
        let bestQ = null, bestRatio = -1, bestRemaining = -1;
        const consider = (q) => {
            try {
                if (!q || q.constructor.name !== 'GainGemsQuest') return;
                if (typeof q.inProgress !== 'function' || !q.inProgress()) return;
                const init = q.initial ? q.initial() : null;
                const done = init === null ? 0 : Math.max(0, (q.focus ? q.focus() : 0) - init);
                const remaining = Math.max(0, (q.amount || 0) - done);
                const ratio = q.amount > 0 ? done / q.amount : 1;
                if (ratio > bestRatio || (ratio === bestRatio && remaining > bestRemaining)) {
                    bestQ = q; bestRatio = ratio; bestRemaining = remaining;
                }
            } catch (e) { /* per-quest */ }
        };
        try {
            const lines = (App.game.quests.questLines && App.game.quests.questLines()) || [];
            for (const ql of lines) {
                if (!this.isActiveQuestLine(ql)) continue;
                consider(ql.curQuestObject());
                break;
            }
        } catch (e) { /* ignore */ }
        for (const q of (this.c.quests || [])) consider(q);
        return bestQ;
    },

    // Cumulative progress of a gain-gems quest: done = focus() - initial()
    // (the same pattern the berry and ball quests use).
    gainGemsProgress(q) {
        try {
            const init = q.initial ? q.initial() : null;
            const done = init === null ? 0 : Math.max(0, (q.focus ? q.focus() : 0) - init);
            return { done, amount: q.amount || 0 };
        } catch (e) { return { done: 0, amount: 0 }; }
    },

    // PokemonType name for a numeric type (guard: the enum may not be a
    // global in every build).
    gemTypeName(t) {
        try {
            if (typeof PokemonType !== 'undefined' && PokemonType[t]) return PokemonType[t];
        } catch (e) { /* ignore */ }
        return `Type ${t}`;
    },

    // TypeEffectiveness name ("NotVery" -> "not very", currencyLabel's
    // style).
    gemEffectName(e) {
        try {
            const n = GameConstants.TypeEffectiveness[e];
            if (n) return n.replace(/([A-Z])/g, ' $1').toLowerCase().trim();
        } catch (e) { /* ignore */ }
        return `effect ${e}`;
    },

    gemNTypes(gems) {
        try { return (gems && gems.constructor && gems.constructor.nTypes) || 18; } catch (e) { return 18; }
    },

    // Overlay state + a Log Book entry when the gem diagnostic CHANGES
    // (the same change-triggered throttle as the mine/farm/shop notes).
    setGemDiag(diag) {
        this.gemDiag = diag;
        if (diag === this.lastGemDiag) return;
        this.lastGemDiag = diag;
        const now = Date.now();
        if (!this.lastGemDiagAt || now - this.lastGemDiagAt >= 5 * GameConstants.MINUTE) {
            this.lastGemDiagAt = now;
            this.logAction(`Gems: ${diag}`);
        }
    },

    // The game skips the capture throw entirely when the matched catch
    // filter's ball is None (the default for already-caught Pokémon: no
    // re-captures → no tokens, no capture-quest progress). Point every
    // enabled filter at the ROTATION ball — the default Poké Ball, or the
    // type an in-progress Buy Poké Balls quest asks for. The game's own
    // fallback (calculatePokeballToUse) drops to the next cheaper stocked
    // ball when the rotation ball runs dry, so a filter never wastes a
    // throw and nothing churns once the filters settle on the rotation.
    manageCatchFilters() {
        try {
            const pf = App.game.pokeballFilters;
            if (!pf || typeof pf.list !== 'function') return;
            const use = this.rotationBall();
            const list = pf.list() || [];
            for (const f of list) {
                if (!f || typeof f.ball !== 'function') continue;
                if (typeof f.enabled === 'function' && !f.enabled()) continue;
                if (f.ball() !== use) f.ball(use);
            }
        } catch (e) { this.logError(e, 'manageCatchFilters'); }
    },

    // The ball the catch rotation throws: the type an in-progress
    // BuyPokeballsQuest asks for (Great/Ultra/Master — bought and spent
    // only while that quest runs), else the default Poké Ball. Reward
    // stock is never spent on routine captures, and a Master Ball waits
    // for the quest that wants one (the Team Rocket line pays one).
    rotationBall() {
        for (const q of this.c.quests) {
            if (q.constructor.name !== 'BuyPokeballsQuest') continue;
            const b = q.pokeball;
            if (b !== undefined && b !== GameConstants.Pokeball.Pokeball) return b;
        }
        return GameConstants.Pokeball.Pokeball;
    },

    getBallCount(ballType) {
        try { return App.game.pokeballs.getBallQuantity(ballType); } catch (e) { return 0; }
    },

    /* ============================================ delegation toggles ==== */

    setAutoClick(on) {
        const ec = this.EC;
        if (!ec) return;
        if (ec.autoClickState() === on) return;
        ec.autoClickState(on);
        try { localStorage.setItem('autoClickState', on); } catch (e) { /* ignore */ }
        try { ec.toggleAutoClickerLoop(); } catch (e) { this.logError(e, 'setAutoClick'); }
        this.paintButton('auto-click-start', on);
    },

    setAutoGym(on) {
        const ec = this.EC;
        if (!ec) return;
        if (ec.autoGymState() === on) return;
        ec.autoGymState(on);
        try { localStorage.setItem('autoGymState', on); } catch (e) { /* ignore */ }
        if (!on) {
            try { GymRunner.autoRestart(false); } catch (e) { /* ignore */ }
            // Any repeat session dies with the toggle — trackGym's end
            // branch (or the next gymRepeat goal) owns the re-arm.
            this.gymRepeatActive = false;
            this.gymRepeatEntered = false;
        }
        try { ec.toggleAutoClickerLoop(); } catch (e) { /* ignore */ }
        this.paintButton('auto-gym-start', on, 'Auto Gym');
    },

    setAutoDungeon(on) {
        const ec = this.EC;
        if (!ec) return;
        if (on && ec.autoGymState && ec.autoGymState()) this.setAutoGym(false);   // mutually exclusive
        if (ec.autoDungeonState() === on) return;
        ec.autoDungeonState(on);
        try { localStorage.setItem('autoDungeonState', on); } catch (e) { /* ignore */ }
        if (on && ec.autoDungeonTracker) {
            ec.autoDungeonTracker.ID = -1;                 // force a fresh dungeon scan
            ec.autoDungeonTracker.stopAfterFinishing = false;
        }
        try { ec.toggleAutoClickerLoop(); } catch (e) { /* ignore */ }
        this.paintButton('auto-dungeon-start', on, 'Auto Dungeon');
    },

    // Cosmetic: keep Enhanced Auto Clicker's own buttons in sync (best-effort)
    paintButton(id, on, label) {
        try {
            const el = document.getElementById(id);
            if (!el) return;
            el.classList.remove('btn-success', 'btn-danger', 'btn-warning');
            el.classList.add(on ? 'btn-success' : 'btn-danger');
            if (label) el.textContent = `${label} [${on ? 'ON' : 'OFF'}]`;
        } catch (e) { /* ignore */ }
    },

    /* ======================================================== status ===== */

    describeGoal() {
        const g = this.goal;
        if (!g) return '—';
        let base;
        switch (g.type) {
            case 'wait': base = `Waiting (${g.reason || 'idle'})`; break;
            case 'gym': base = `Challenging ${g.gym ? g.gym.leaderName : '?'}'s Gym`; break;
            case 'gymRepeat': base = `Repeating ${g.gym ? g.gym.leaderName : '?'}'s Gym [post-league]`; break;
            case 'dungeon': base = `Running the ${g.dungeon || '?'} dungeon${g.via ? ` [${g.via}${g.purpose ? `: ${g.purpose}` : ''}]` : ''}${g.evoFor ? ` → ${g.evoFor}` : ''}`; break;
            case 'talkNPC': base = `Talking to an NPC in ${g.town}`; break;
            case 'tempBattle': base = `Challenging ${g.battle ? this.battleLabel(g.battle) : 'a Trainer'}`; break;
            case 'travel': base = `Traveling to ${this.regionName(this.c.highestRegion + 1)}`; break;
            case 'route': base = `Grinding Route ${g.route} (${this.regionName(g.region)})${g.via ? ` [${g.via}]` : ''}${g.huntName ? ` — hunting ${g.huntName}` : ''}${g.evoFor ? ` → ${g.evoFor}` : ''}${g.prepFor ? ` — preparing for ${g.prepFor}` : ''}${g.tokenFarm && g.chainDungeon ? ` — earning tokens for ${g.chainDungeon}` : ''}`; break;
            default: base = g.type; break;
        }
        return g.questLine ? `${base} · ${g.questLine}` : base;
    },

    regionName(region) {
        try {
            const n = GameConstants.Region[region];
            return n ? (n.charAt(0).toUpperCase() + n.slice(1)) : String(region);
        } catch (e) { return String(region); }
    },

    updateStatus(gs, mode) {
        const el = document.getElementById('gameplaybot-body');
        if (!el || el.style.display === 'none') {
            const stateEl = document.getElementById('gameplaybot-state');
            if (stateEl) stateEl.textContent = this.running ? (mode || '') : 'paused';
            return;
        }
        const c = this.c;
        const stateEl = document.getElementById('gameplaybot-state');
        if (stateEl) stateEl.textContent = this.running ? (mode || '') : 'paused';

        const set = (id, text) => { const e = document.getElementById(id); if (e) e.textContent = text; };
        let goalText = this.describeGoal();
        if (this.lastComputeErrorAt && Date.now() - this.lastComputeErrorAt < 15000) {
            goalText += `  ⚠ ${this.lastComputeError}`;   // frozen-goal warning
        }
        if (this.prepDiag) goalText += `  · prep: ${this.prepDiag}`;
        if (this.questLineDiag) goalText += `  · line: ${this.questLineDiag}`;
        try {
            const dex = this.dexStatus();
            if (dex.active || this.settings.pokedexFirst) {
                goalText += `  · dex ${dex.caught}/${dex.total}`;
            }
        } catch (e) { /* ignore */ }
        if (this.dexHoldHint) goalText += `  · ${this.dexHoldHint}`;
        if (this.shopMonDiag) goalText += `  · shop: ${this.shopMonDiag}`;
        if (this.gemDiag) goalText += `  · gems: ${this.gemDiag}`;
        if (this.noProgressFor >= 60 && this.goal && this.goal.type !== 'wait') {
            goalText += `  ⏸ ${this.noProgressFor}s no progress`;
        }
        set('gb-goal', goalText);
        set('gb-quest', this.c.questLine
            ? `${this.c.questLine}${this.c.questText ? `: ${this.c.questText}` : ''}`
            : 'No active quest line');
        // player.town persists after moveToRoute, so prefer the route while
        // one is active - otherwise the overlay shows a stale town (e.g.
        // "Town: Bill's House" while grinding Route 22).
        set('gb-where', c.route && c.route > 0
            ? `Route ${c.route} · ${this.regionName(c.region)}`
            : (c.town ? `Town: ${c.town}` : this.regionName(c.region)));
        set('gb-stats', `ATK ${this.fmt(c.clickAttack)}  ·  🏅 ${c.badges}  ·  $${this.fmt(c.money)}  ·  ★${this.fmt(c.questPoints)}`);
        set('gb-res', `🎟️ ${this.fmt(c.tokens)} tokens  ·  ⚪ ${this.fmt(c.balls)} balls`);
        try {
            // Oak Item leveling progress: each EQUIPPED item's level and
            // EXP against the gate canBuy checks (exp >= expList[level]).
            // An item pinned at its EXP cap with no level-up is the wallet
            // holding it — the gb-stats line above shows the money.
            const oi = App.game.oakItems;
            const parts = [];
            if (oi && oi.itemList) {
                for (let i = 0; i < oi.itemList.length; i++) {
                    const item = oi.itemList[i];
                    if (!item || !item.isActive) continue;
                    const lv = item.level || 0;
                    if (item.maxLevel !== undefined && lv >= item.maxLevel) { parts.push(`${this.oakItemName(i)} MAX`); continue; }
                    const need = item.expList ? item.expList[lv] : undefined;
                    parts.push(`${this.oakItemName(i)} Lv${lv} ${Math.floor(item.exp || 0)}/${need === undefined ? '?' : need}`);
                }
            }
            set('gb-oak', parts.length ? `Oak: ${parts.join(' · ')}` : 'Oak: none equipped');
        } catch (e) { /* ignore */ }
        try {
            // Activity script states: ✓ enabled AND injected this session,
            // ↻ flag set but not injected yet (restart picks it up), · off.
            set('gb-acts', GAMEPLAYBOT_ACTIVITIES
                .map((a) => {
                    if (localStorage.getItem(a.script) !== 'true') return `${a.label} ·`;
                    let s = `${a.label} ${this.activityLoaded(a.script) ? '✓' : (App.isUsingClient ? '↻' : '·')}`;
                    // The mine and the farm carry their live diagnostics —
                    // "Mine ✓" alone can't tell an idle mine from a mining
                    // one, and "Farm ✓" can't tell a stalled farm from a
                    // progressing one.
                    if (a.script === 'enhancedautomine' && this.mineDiag) s += ` (${this.mineDiag})`;
                    if (a.script === 'simpleautofarmer' && this.farmDiag) s += ` (${this.farmDiag})`;
                    return s;
                })
                .join(' · '));
        } catch (e) { /* ignore */ }
        set('gb-deps', `EnhancedAC ${this.deps.enhancedautoclicker ? '✓' : '✗'}  ·  AutoQuest ${this.deps.autoquestcompleter ? '✓' : '✗'}${this.restartPending ? ' (restart!)' : ''}`
            + (this.logbookDiag ? `  ·  log ✗ ${String(this.logbookDiag).slice(0, 44)}`
                : this.logbookMarkerAt ? '  ·  log ✓' : '  ·  log …'));

        const logEl = document.getElementById('gb-log');
        if (logEl) logEl.innerHTML = this.recentActions.map((a) => `<div>${a}</div>`).join('');
    },

    fmt(n) {
        if (n === null || n === undefined || isNaN(n)) return '?';
        if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
        if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
        if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
        return String(Math.floor(n));
    },

    logAction(msg) {
        const time = new Date().toLocaleTimeString();
        this.recentActions.unshift(`${time} — ${msg}`);
        if (this.recentActions.length > 6) this.recentActions.length = 6;
        const logEl = document.getElementById('gb-log');
        if (logEl) logEl.innerHTML = this.recentActions.map((a) => `<div>${a}</div>`).join('');
        // The bot's own panel is easy to miss and gone after a restart —
        // every action ALSO goes to the in-game Log Book (OTHER type,
        // raw text via the notTranslated key) so the whole history is
        // reviewable in the game's own UI.
        this.logbook(msg);
    },

    // One Log Book entry, best-effort (the module may be absent in old
    // saves; the OTHER filter may be toggled off in settings). Failures
    // are recorded, not swallowed: the overlay shows them next to the
    // dependency checks, so a broken bridge is visible without a console.
    logbook(text) {
        try {
            const type = (typeof LogBookTypes !== 'undefined' && LogBookTypes && LogBookTypes.OTHER)
                ? LogBookTypes.OTHER
                : { display: 'dark', label: 'OTHER' };
            App.game.logbook.newLog(type, { key: 'notTranslated', vars: { text } });
            this.logbookDiag = '';
        } catch (e) {
            this.logbookDiag = (e && e.message) ? String(e.message) : String(e);
        }
    },

    notify(type, title, message) {
        try {
            Notifier.notify({
                type: (NotificationConstants.NotificationOption && NotificationConstants.NotificationOption[type]) || type,
                title,
                message,
                timeout: GameConstants.SECOND * 8,
            });
        } catch (e) { /* ignore */ }
    },

    logError(e, ctx) {
        const now = Date.now();
        if (now - this._lastErrorAt < 5000 && this._lastErrorCtx === ctx) return;
        this._lastErrorAt = now;
        this._lastErrorCtx = ctx;
        console.error(`[GameplayBot] ${ctx}:`, e);
        this.logbook(`⚠ ${ctx}: ${(e && e.message) || e}`);
    },

    /* ============================================================= UI ==== */

    buildStatusUI() {
        if (document.getElementById('gameplaybot-panel')) return;

        const panel = document.createElement('div');
        panel.id = 'gameplaybot-panel';
        panel.style.cssText = 'position:fixed;bottom:8px;right:8px;z-index:2000;' +
            'background:rgba(30,30,38,0.92);color:#eee;border:1px solid #555;border-radius:8px;' +
            'font-size:11px;max-width:280px;box-shadow:0 2px 8px rgba(0,0,0,0.5);font-family:inherit;';

        const header = document.createElement('div');
        header.style.cssText = 'display:flex;align-items:center;gap:6px;padding:5px 8px;cursor:pointer;' +
            'border-bottom:1px solid #555;font-weight:bold;';
        header.innerHTML = `<span>🤖 Gameplay Bot</span>` +
            `<span id="gameplaybot-state" style="flex:1;font-weight:normal;color:#9cf;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>`;
        const runBtn = document.createElement('button');
        runBtn.id = 'gameplaybot-run';
        runBtn.className = 'btn btn-sm ' + (this.running ? 'btn-secondary' : 'btn-success');
        runBtn.style.cssText = 'padding:0 6px;font-size:10px;';
        runBtn.textContent = this.running ? '⏸' : '▶';
        runBtn.title = this.running ? 'Pause' : 'Resume';
        runBtn.addEventListener('click', (ev) => { ev.stopPropagation(); this.setRunning(!this.running); });
        const collapseBtn = document.createElement('button');
        collapseBtn.className = 'btn btn-sm btn-outline-secondary';
        collapseBtn.style.cssText = 'padding:0 6px;font-size:10px;';
        collapseBtn.textContent = '–';
        collapseBtn.title = 'Collapse';
        collapseBtn.addEventListener('click', (ev) => { ev.stopPropagation(); this.toggleBody(); });
        header.appendChild(runBtn);
        header.appendChild(collapseBtn);
        header.addEventListener('click', () => this.toggleBody());

        const body = document.createElement('div');
        body.id = 'gameplaybot-body';
        body.style.cssText = 'padding:6px 8px;display:flex;flex-direction:column;gap:3px;';
        body.innerHTML =
            `<div id="gb-goal" style="color:#ffd479;font-weight:bold;"></div>` +
            `<div id="gb-quest" style="color:#8fd6a0;"></div>` +
            `<div id="gb-where"></div>` +
            `<div id="gb-stats"></div>` +
            `<div id="gb-res"></div>` +
            `<div id="gb-oak" style="color:#c9a0dc;"></div>` +
            `<div id="gb-acts" style="color:#aaa;"></div>` +
            `<div id="gb-deps" style="color:#aaa;"></div>` +
            `<div id="gb-log" style="margin-top:3px;border-top:1px dashed #555;padding-top:3px;color:#bbb;max-height:90px;overflow:auto;"></div>`;

        panel.appendChild(header);
        panel.appendChild(body);
        document.body.appendChild(panel);
    },

    toggleBody() {
        const body = document.getElementById('gameplaybot-body');
        if (!body) return;
        const hidden = body.style.display === 'none';
        body.style.display = hidden ? 'flex' : 'none';
    },

    buildSettingsUI() {
        let settingsBody;
        try {
            settingsBody = createScriptSettingsContainer('Gameplay Bot');
        } catch (e) {
            this.logError(e, 'buildSettingsUI');
            return;
        }
        if (!settingsBody) return;

        for (const def of GAMEPLAYBOT_SETTING_DEFS) {
            const tr = document.createElement('tr');
            const value = this.settings[def.key];
            if (def.type === 'bool') {
                tr.innerHTML =
                    `<td class="p-2 col-md-8"><label class="m-0" for="gb-set-${def.key}">${def.label}</label></td>` +
                    `<td class="p-2 col-md-4" style="text-align:right;"><input id="gb-set-${def.key}" type="checkbox"></td>`;
                settingsBody.appendChild(tr);
                const input = tr.querySelector('input');
                input.checked = !!value;
                input.addEventListener('change', () => {
                    this.settings[def.key] = input.checked;
                    saveSetting('gameplaybot_' + def.key, input.checked);
                    if (def.key === 'tickRate') this.startLoop();
                });
            } else {
                tr.innerHTML =
                    `<td class="p-2 col-md-8"><label class="m-0" for="gb-set-${def.key}">${def.label}</label></td>` +
                    `<td class="p-2 col-md-4"><input id="gb-set-${def.key}" type="number" class="form-control form-control-sm" ` +
                    `min="${def.min}" max="${def.max}" step="${def.step}" style="max-width:110px;margin-left:auto;"></td>`;
                settingsBody.appendChild(tr);
                const input = tr.querySelector('input');
                input.value = value;
                input.addEventListener('change', () => {
                    let v = parseFloat(input.value);
                    if (isNaN(v)) v = GAMEPLAYBOT_SETTINGS_DEFAULTS[def.key];
                    v = Math.min(def.max, Math.max(def.min, v));
                    input.value = v;
                    this.settings[def.key] = v;
                    saveSetting('gameplaybot_' + def.key, v);
                    if (def.key === 'tickRate') this.startLoop();
                });
            }
        }
    },
};

/* ======================================================================== */
/*  Shared script helpers (same pattern as the other Pokeclicker scripts)    */
/* ======================================================================== */

function loadSetting(key, defaultVal) {
    var val;
    try {
        val = JSON.parse(localStorage.getItem(key));
        if (val == null || typeof val !== typeof defaultVal || (typeof val == 'object' && val.constructor.name !== defaultVal.constructor.name)) {
            throw new Error;
        }
    } catch {
        val = defaultVal;
        localStorage.setItem(key, JSON.stringify(defaultVal));
    }
    return val;
}

function saveSetting(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
}

/**
 * Creates container for scripts settings in the settings menu, adding scripts tab if it doesn't exist yet
 */
function createScriptSettingsContainer(name) {
    const settingsID = name.replaceAll(/s/g, '').toLowerCase();
    var settingsContainer = document.getElementById('settings-scripts-container');

    // Create scripts settings tab if it doesn't exist yet
    if (!settingsContainer) {
        // Fixes the Scripts nav item getting wrapped to the bottom by increasing the max width of the window
        document.querySelector('#settingsModal div').style.maxWidth = '850px';
        // Create and attach script settings tab link
        const settingTabs = document.querySelector('#settingsModal ul.nav-tabs');
        const li = document.createElement('li');
        li.classList.add('nav-item');
        li.innerHTML = `<a class="nav-link" href="#settings-scripts" data-toggle="tab">Scripts</a>`;
        settingTabs.appendChild(li);
        // Create and attach script settings tab contents
        const tabContent = document.querySelector('#settingsModal .tab-content');
        scriptSettings = document.createElement('div');
        scriptSettings.classList.add('tab-pane');
        scriptSettings.setAttribute('id', 'settings-scripts');
        tabContent.appendChild(scriptSettings);
        settingsContainer = document.createElement('div');
        settingsContainer.setAttribute('id', 'settings-scripts-container');
        scriptSettings.appendChild(settingsContainer);
    }

    // Create settings container
    const settingsTable = document.createElement('table');
    settingsTable.classList.add('table', 'table-striped', 'table-hover', 'm-0');
    const header = document.createElement('thead');
    header.innerHTML = `<tr><th colspan="2">${name}</th></tr>`;
    settingsTable.appendChild(header);
    const settingsBody = document.createElement('tbody');
    settingsBody.setAttribute('id', `settings-scripts-${settingsID}`);
    settingsTable.appendChild(settingsBody);

    // Insert settings container in alphabetical order
    let settingsList = Array.from(settingsContainer.children);
    let insertBefore = settingsList.find(elem => elem.querySelector('tbody').id > `settings-scripts-${settingsID}`);
    if (insertBefore) {
        insertBefore.before(settingsTable);
    } else {
        settingsContainer.appendChild(settingsTable);
    }

    return settingsBody;
}

function loadEpheniaScript(scriptName, initFunction, priorityFunction) {
    function reportScriptError(scriptName, error) {
        console.error(`Error while initializing '${scriptName}' userscript:\n${error}`);
        Notifier.notify({
            type: NotificationConstants.NotificationOption.warning,
            title: scriptName,
            message: `The '${scriptName}' userscript crashed while loading. Check for updates or disable the script, then restart the game.\n\nReport script issues to the script developer, not to the Pokéclicker team.`,
            timeout: GameConstants.DAY,
        });
    }
    const windowObject = !App.isUsingClient ? unsafeWindow : window;
    // Inject handlers if they don't exist yet
    if (windowObject.epheniaScriptInitializers === undefined) {
        windowObject.epheniaScriptInitializers = {};
        const oldInit = Preload.hideSplashScreen;
        var hasInitialized = false;

        // Initializes scripts once enough of the game has loaded
        Preload.hideSplashScreen = function (...args) {
            var result = oldInit.apply(this, args);
            if (App.game && !hasInitialized) {
                // Initialize all attached userscripts
                Object.entries(windowObject.epheniaScriptInitializers).forEach(([scriptName, initFunction]) => {
                    try {
                        initFunction();
                    } catch (e) {
                        reportScriptError(scriptName, e);
                    }
                });
                hasInitialized = true;
            }
            return result;
        }
    }

    // Prevent issues with duplicate script names
    if (windowObject.epheniaScriptInitializers[scriptName] !== undefined) {
        console.warn(`Duplicate '${scriptName}' userscripts found!`);
        Notifier.notify({
            type: NotificationConstants.NotificationOption.warning,
            title: scriptName,
            message: `Duplicate '${scriptName}' userscripts detected. This could cause unpredictable behavior and is not recommended.`,
            timeout: GameConstants.DAY,
        });
        let number = 2;
        while (windowObject.epheniaScriptInitializers[`${scriptName} ${number}`] !== undefined) {
            number++;
        }
        scriptName = `${scriptName} ${number}`;
    }
    // Add initializer for this particular script
    windowObject.epheniaScriptInitializers[scriptName] = initFunction;
    // Run any functions that need to execute before the game starts
    if (priorityFunction) {
        $(document).ready(() => {
            try {
                priorityFunction();
            } catch (e) {
                reportScriptError(scriptName, e);
                // Remove main initialization function
                windowObject.epheniaScriptInitializers[scriptName] = () => null;
            }
        });
    }
}

function initGameplayBot() {
    GameplayBot.init();
}

/* Boot: run in the desktop client only when enabled, always under userscript managers */
if (!App.isUsingClient || localStorage.getItem('gameplaybot') === 'true') {
    // v0.5.2: pre-sync activity flags/toggles at OUR injection time. The
    // desktop app injects each script only if its localStorage flag is
    // already 'true', and it processes files before we register (root
    // scripts first, then custom/ alphabetically) — writing now lets every
    // script processed after us start in THIS launch instead of waiting
    // for a restart. ensureDependencies keeps everything in sync afterwards.
    try {
        for (const act of GAMEPLAYBOT_ACTIVITIES) {
            const on = loadSetting('gameplaybot_' + act.key, GAMEPLAYBOT_SETTINGS_DEFAULTS[act.key]);
            const desired = on ? 'true' : 'false';
            if (localStorage.getItem(act.script) !== desired) localStorage.setItem(act.script, desired);
            if (!on) continue;
            for (const [k, v] of act.toggles || []) {
                if (localStorage.getItem(k) !== String(v)) localStorage.setItem(k, String(v));
            }
            for (const [k, v] of act.defaults || []) {
                if (localStorage.getItem(k) == null) localStorage.setItem(k, String(v));
            }
        }
    } catch (e) { console.error('gameplaybot: activity pre-sync failed', e); }
    loadEpheniaScript('gameplaybot', initGameplayBot);
}