> **Moved:** this now lives in [gmem](https://github.com/yksanjo/gmem) as [`real-world/kamino-klend/`](https://github.com/yksanjo/gmem/tree/main/real-world/kamino-klend). History is kept there. This repo is archived.

# gmem example — Kamino klend

What [gmem](https://github.com/yksanjo/gmem) project memory looks like when
pointed at [Kamino klend](https://github.com/Kamino-Finance/klend) — the
Kamino lending program (multi-asset reserves, obligations, flash loans).

This example is built **from public sources only** (`klend` Anchor config,
`klend-sdk` IDLs, `audits` repo). It does not use any non-public information.

## What's in `gmem.db`

| Kind         | Count | Source                                                                |
|--------------|------:|-----------------------------------------------------------------------|
| Program      | 2     | `gmem.ingest_anchor` (mainnet + devnet, same program ID)              |
| Decision     | 6     | IDL shape + handler names + audit cadence — every entry cites source  |
| Finding      | 8     | One pointer per audit family in Kamino-Finance/audits (15+ reports)   |
| Integration  | 7     | Kamino Farms, Scope, Pyth, Switchboard, Jupiter Perps, kvault, SPL    |
| Instruction  | 16    | Representative subset of the 51 IDL instructions                      |

Reproduce locally:

```bash
git clone https://github.com/yksanjo/gmem-example-kamino-klend
cd gmem-example-kamino-klend
npm install        # installs @yksanjo/gmem from npm
npm run build      # writes gmem.db + RECALL.md
node recall.mjs "flash loan"
```

## Why this example is interesting

klend's IDL reveals several design choices that wouldn't show up in a
generic indexer or in the README:

- **V1 + V2 instructions coexist** — every obligation-mutating instruction
  ships in both V1 and V2 form (`depositObligationCollateralV2`,
  `liquidateObligationAndRedeemReserveCollateralV2`, etc.). That's a real
  decision about rolling upgrades vs flag-day cutovers.
- **Flash loans are first-class** — `flashBorrowReserveLiquidity` +
  `flashRepayReserveLiquidity` live inside klend, not in a separate program.
- **Referrers are on-chain state** — `ReferrerState`, `ReferrerTokenState`,
  and `ShortUrl` are three of the program's nine account kinds.
- **15+ audits across minor releases** — Certora, OtterSec, Offside, sec3,
  Ackee, and OSec formal verification, often re-engaged per minor version.

Each is captured as a `Decision` with rationale, alternatives, and citation.

## What an agent sees

```text
> gmem.recall("flash loan")

[Decision] Flash loans built into the lending program, not a separate primitive
   Expose flashBorrowReserveLiquidity + flashRepayReserveLiquidity as first-class
   instructions inside klend. Atomic borrow-then-repay sequences are core to
   liquidation and arbitrage flows on Kamino.
```

```text
> gmem.recall("v2 instruction upgrade")

[Decision] V1 + V2 instructions coexist for safe rolling upgrades
   Ship V2 variants for every obligation-mutating instruction alongside V1.
   Lets the protocol roll out account-layout changes without breaking
   integrators still calling V1.
```

Full demo output: [`RECALL.md`](./RECALL.md).

## Companion examples

- [gmem-example-squads-v4](https://github.com/yksanjo/gmem-example-squads-v4) — multisig
- [gmem-example-marginfi-v2](https://github.com/yksanjo/gmem-example-marginfi-v2) — lending with embedded Drift integration

## What this is *not*

- Not affiliated with or endorsed by Kamino Finance.
- Not a security review. `Finding` entries are index pointers to public audits.
- Decisions are inferences from the IDL and source repo, with citations. Where
  the underlying program reasoning differs, the citation lets a reviewer
  correct the entry.

## License

MIT.
