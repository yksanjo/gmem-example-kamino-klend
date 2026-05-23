// Build a gmem memory database for Kamino klend.
//
//   npm install
//   npm run build
//
// Source layout:
//   target/idl/klend.json   ← pinned copy from Kamino-Finance/klend-sdk
//   Anchor.toml             ← matches Kamino-Finance/klend/Anchor.toml, plus
//                             explicit mainnet/devnet entries
//
// Public sources only — this example does NOT use insider liquidation context.

import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileSync, readFileSync } from "node:fs";
import { Store } from "@yksanjo/gmem/dist/db.js";
import { ingestAnchorWorkspace } from "@yksanjo/gmem/dist/ingest/anchor.js";

const here = dirname(fileURLToPath(import.meta.url));
process.env.GMEM_DB = resolve(here, "gmem.db");

const store = new Store();
console.log(`gmem db: ${store.path}\n`);

const idl = JSON.parse(readFileSync(resolve(here, "target/idl/klend.json"), "utf8"));
const idlInstructions = (idl.instructions ?? []).map((i) => i.name);
const idlAccounts = (idl.accounts ?? []).map((a) => a.name);
console.log(`IDL: klend — ${idlInstructions.length} instructions, ${idlAccounts.length} accounts, ${(idl.errors ?? []).length} errors`);

// ── (a) Anchor auto-ingest ──────────────────────────────────────────────
const report = ingestAnchorWorkspace(here);
console.log(`\ningest_anchor: found ${report.programs.length} program(s)`);
for (const p of report.programs) {
  const { id, version } = store.write("Program", {
    id: p.id,
    cluster: p.cluster,
    name: p.name,
    ...(p.idlHash ? { idlHash: p.idlHash } : {}),
    notes: "Auto-ingested. IDL pinned from Kamino-Finance/klend-sdk.",
  });
  console.log(`  Program write: ${id} v${version} (cluster=${p.cluster})`);
}

// ── (b) Decisions — each cites a public source ─────────────────────────
const decisions = [
  {
    title: "V1 + V2 instructions coexist for safe rolling upgrades",
    decision:
      "Ship V2 variants for every obligation-mutating instruction (depositObligationCollateralV2, withdrawObligationCollateralV2, borrowObligationLiquidityV2, repayObligationLiquidityV2, liquidateObligationAndRedeemReserveCollateralV2, etc.) alongside the V1 versions.",
    rationale:
      "Lets the protocol roll out account-layout or accounting changes without breaking integrators still calling V1. Both versions remain callable until clients migrate. Source: klend IDL — see `*V2` instructions matching every base operation.",
    alternatives: [
      "Hard cutover on a flag day — breaks every integrator simultaneously",
      "Branch by program ID — fragments the lending market",
    ],
    date: "2024-01-01T00:00:00Z",
  },
  {
    title: "Flash loans built into the lending program, not a separate primitive",
    decision:
      "Expose `flashBorrowReserveLiquidity` + `flashRepayReserveLiquidity` as first-class instructions inside klend.",
    rationale:
      "Atomic borrow-then-repay sequences are core to liquidation and arbitrage flows on Kamino. Keeping them in the same program avoids a CPI hop and lets the program enforce the borrow/repay invariant directly. Source: klend IDL.",
    alternatives: [
      "Generic flash-loan program callable across lending markets — adds a CPI per flash loan",
    ],
    date: "2024-01-01T00:00:00Z",
  },
  {
    title: "Native farms integration via initFarmsForReserve / initObligationFarmsForReserve",
    decision:
      "Couple Kamino Farms emission tracking directly to Reserve and Obligation accounts via dedicated init/refresh instructions.",
    rationale:
      "Borrow/lend incentive farms need per-position state synced with each user obligation. Doing it via dedicated instructions keeps the farm refresh in the same tx that mutates the underlying obligation, eliminating snapshot drift. Source: klend IDL — initFarmsForReserve, initObligationFarmsForReserve, refreshObligationFarmsForReserve.",
    alternatives: [
      "External crank refreshes farm state — drifts under high obligation churn",
    ],
    date: "2024-01-01T00:00:00Z",
  },
  {
    title: "Referrer rebates as first-class on-chain state",
    decision:
      "Define ReferrerState, ReferrerTokenState, and ShortUrl as account kinds, with dedicated init/withdraw/delete instructions and short-URL routing.",
    rationale:
      "Frontends earn protocol-fee rebates by routing users through their referrer short URL; tracking this on-chain (rather than off-chain attribution) makes the program the single source of truth for rebate payouts. Source: klend IDL — ShortUrl is one of only 9 account kinds.",
    alternatives: [
      "Off-chain referrer attribution — relies on trusted indexer; auditable but disputable",
    ],
    date: "2024-01-01T00:00:00Z",
  },
  {
    title: "Same program ID across all clusters",
    decision:
      "Deploy `KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD` as the canonical klend program ID on every cluster.",
    rationale:
      "Lets every integrator pin one constant. Anchor.toml in Kamino-Finance/klend lists this under `[programs.localnet]` even though it matches the on-chain mainnet deployment. Source: Kamino-Finance/klend/Anchor.toml.",
    alternatives: [
      "Distinct mainnet/devnet IDs (Marginfi pattern) — firewalls test from production",
    ],
    date: "2024-01-01T00:00:00Z",
  },
  {
    title: "Sustained external audit cadence — every minor release re-audited",
    decision:
      "Re-engage Certora, OtterSec, and Offside Labs on each minor release (1.13.0 → 1.13.1 → 1.14.0 → 1.15.0 → 1.16.0 → 1.17.0).",
    rationale:
      "klend handles billions in TVL across reserves; the cost of a per-release audit is small vs the cost of a missed bug shipping under cover of 'minor.' Source: Kamino-Finance/audits — 15+ klend-specific audit reports.",
    alternatives: [
      "Audit on major releases only — common in DeFi, leaves a 12-month window of unaudited drift",
    ],
    date: "2024-01-01T00:00:00Z",
  },
];
for (const d of decisions) {
  const r = store.write("Decision", d);
  console.log(`  Decision write: ${r.id.slice(0, 8)} v${r.version} — ${d.title}`);
}

// ── (b) Findings — index pointers to klend's 15+ public audits ─────────
const audits = [
  ["sec3 klend audit", "kamino_klend_sec3.pdf"],
  ["Ackee Blockchain klend audit + fuzz tests", "kamino_lend_ackee_blockchain.pdf + kamino_lend_ackee_blockchain_fuzz_tests.pdf"],
  ["OtterSec klend baseline audit", "kamino_lend_ottersec.pdf"],
  ["OtterSec audits 1.13.0 → 1.17.0 (5 reports)", "kamino_lend_ottersec_1.13.0.pdf through kamino_lend_ottersec_1.16.0_and_1.17.0.pdf"],
  ["Certora audits 1.13.0 → 1.17.0 (6 reports)", "kamino_lend_certora.pdf through kamino_lend_certora_1.17.0.pdf"],
  ["Offside Labs audits 1.13.0, 1.13.1, 1.14.0", "kamino_lend_offside_1.13.0.pdf etc."],
  ["OSec formal verification", "kamino_lend_osec_formal_verification.pdf"],
  ["Min value invariant audit 1.14.1", "kamino_lend_min_value_1.14.1.pdf"],
];
for (const [title, path] of audits) {
  const r = store.write("Finding", {
    severity: "info",
    title,
    summary: `Audit pointer for klend — full report(s) at github.com/Kamino-Finance/audits/${path}. Index entry only; load the original PDF for specific findings.`,
    status: "fixed",
    discoveredAt: "2024-01-01T00:00:00Z",
  });
  console.log(`  Finding write: ${r.id.slice(0, 8)} v${r.version} — ${title}`);
}

// ── (b) Integrations — IDL-vendored and account-evidenced ──────────────
const integrations = [
  {
    name: "Kamino Farms (kfarms)",
    programId: "FarmsPZpWu9i7Kky8tPN37rs2TpmMrAZrC7S7vJa91Hr",
    versionPinned: "production",
    purpose: "Borrow/lend incentive farms. Coupled via initFarmsForReserve, initObligationFarmsForReserve, refreshObligationFarmsForReserve instructions in klend.",
    addedAt: "2024-01-01T00:00:00Z",
  },
  {
    name: "Scope Oracle Aggregator",
    programId: "HFn8GnPADiny6XqUoWE8uRPPxb29ikn4yTuPa9MF2fWJ",
    versionPinned: "scope",
    purpose: "Primary price oracle for each Reserve. Kamino-Finance/scope is the public source.",
    addedAt: "2024-01-01T00:00:00Z",
  },
  {
    name: "Pyth Receiver (push-based)",
    programId: "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ",
    versionPinned: "receiver",
    purpose: "Backup oracle source. IDL vendored at klend-sdk/src/idl/pyth_rec.json.",
    addedAt: "2024-01-01T00:00:00Z",
  },
  {
    name: "Switchboard V2",
    programId: "SW1TCH7qEPTdLsDHRgPuMQjbQxKdH2aBStViMFnt64f",
    versionPinned: "v2",
    purpose: "Additional oracle source. IDL vendored at klend-sdk/src/idl/switchboard_v2.json.",
    addedAt: "2024-01-01T00:00:00Z",
  },
  {
    name: "Jupiter Perps",
    programId: "PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu",
    versionPinned: "v1",
    purpose: "Used by klend liquidation flows for collateral swap routing. IDL vendored at klend-sdk/src/idl/jupiter_perps.json.",
    addedAt: "2024-01-01T00:00:00Z",
  },
  {
    name: "Kamino Vaults (kvault)",
    programId: "kvauTFR8qm1dhniz6pYuBZkuene3Hfrs1VQhVRgCNrr",
    versionPinned: "production",
    purpose: "kvault sits on top of klend reserves. IDL vendored at klend-sdk/src/idl/kvault.json.",
    addedAt: "2024-01-01T00:00:00Z",
  },
  {
    name: "SPL Token",
    programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    versionPinned: "spl-token",
    purpose: "Reserve liquidity + collateral token movements.",
    addedAt: "2024-01-01T00:00:00Z",
  },
];
for (const i of integrations) {
  const r = store.write("Integration", i);
  console.log(`  Integration write: ${r.id} v${r.version} — ${i.name}`);
}

// ── Instructions — 16 distinctive ones from the 51 in IDL ──────────────
const featured = [
  "initLendingMarket",
  "initReserve",
  "updateReserveConfig",
  "initObligation",
  "depositReserveLiquidityAndObligationCollateral",
  "borrowObligationLiquidity",
  "borrowObligationLiquidityV2",
  "repayObligationLiquidity",
  "withdrawObligationCollateralAndRedeemReserveCollateral",
  "liquidateObligationAndRedeemReserveCollateral",
  "liquidateObligationAndRedeemReserveCollateralV2",
  "flashBorrowReserveLiquidity",
  "flashRepayReserveLiquidity",
  "initFarmsForReserve",
  "initReferrerStateAndShortUrl",
  "markObligationForDeleveraging",
].filter((n) => idlInstructions.includes(n));

for (const name of featured) {
  const r = store.write("Instruction", {
    program: "klend",
    name,
    purpose: `IDL instruction from klend. See target/idl/klend.json instructions[name=${name}] for full account list.`,
  });
  console.log(`  Instruction write: ${r.id} v${r.version}`);
}

// ── Recall demos ─────────────────────────────────────────────────────────
const queries = [
  "klend program",
  "flash loan",
  "liquidate",
  "audit history",
  "farms integration",
  "referrer",
  "v2 instruction upgrade",
  "scope oracle",
];
const lines = [];
const log = (s = "") => { console.log(s); lines.push(s); };
log("# gmem.recall demos — Kamino klend");
log("");
log("Generated by `node build-memory.mjs`. FTS5 is AND-of-prefix matching;");
log("queries use keyword phrasing a real agent would emit.");
log("");
for (const q of queries) {
  log(`### \`gmem.recall("${q}")\``);
  log("");
  const results = store.recall(q, undefined, 5);
  if (!results.length) {
    log("_no matches_");
  } else {
    for (const r of results) {
      const e = r.entity;
      const title = e.title || e.name || `${r.kind} ${r.naturalId}`;
      const detail =
        e.decision || e.summary || e.purpose ||
        (e.cluster ? `cluster=${e.cluster}, id=${e.id}` : JSON.stringify(e));
      log(`- **[${r.kind}] ${title}** — ${String(detail).slice(0, 220)}`);
    }
  }
  log("");
}

writeFileSync(resolve(here, "RECALL.md"), lines.join("\n"));
store.close();
console.log(`\ndb written to ${process.env.GMEM_DB}`);
console.log(`recall demo written to ${resolve(here, "RECALL.md")}`);
