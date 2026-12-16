#!/usr/bin/env node
// Token catalogue checks (Slice C games 2026-12-16): own + shared items,
// 20-50 tokens, cosmetic-only, fail-closed server entitlement.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = mkdtempSync(join(tmpdir(), 'sleeves-token-'));
writeFileSync(join(dir, 'entry.ts'), `export * from '${process.cwd()}/src/game/tokenCatalogue.ts';\n`);
const outfile = join(dir, 'bundle.mjs');
await build({ entryPoints: [join(dir, 'entry.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
const m = await import(pathToFileURL(outfile).href);
let passed = 0;
const check = (c, msg) => { if (!c) throw new Error(`FAIL: ${msg}`); passed++; console.log(`ok ${passed} - ${msg}`); };
check(m.validateTokenCatalogue().ok, 'catalogue validates (own+shared, 20-50, cosmetic-only)');
check(m.listTokenCatalogue({ scope: 'project' }).length >= 8, 'own project items present');
check(m.TOKEN_ENTITLEMENT_ENDPOINT === null && !m.TOKEN_CATALOGUE_FLAG.purchaseAllowed, 'endpoint null, purchases flag-off');
const paid = m.TOKEN_CATALOGUE.find((i) => i.routes.length === 1 && i.routes[0] === 'tokens');
check(!m.requestTokenPurchase(paid.id).granted, 'purchase grants nothing while flag-off');
check(!m.resolveTokenEntitlement(paid.id, { serverEntitlements: { source: 'local', verified: true, ownedItemIds: [paid.id] } }).allowed, 'local claim ignored (fail-closed)');
check(m.resolveTokenEntitlement(paid.id, { serverEntitlements: { source: 'server', verified: true, ownedItemIds: [paid.id] } }).allowed, 'verified server entitlement unlocks');
check(!m.creditsToTokens(100).ok && !m.tokensToCredits(50).ok, 'credits never convert to/from tokens');
check(!m.TOKEN_CATALOGUE.some((i) => /(dark|cipher|vehicle|gun)/i.test(i.id)), 'no Dark/Cipher/vehicle/gun items');
const free = m.TOKEN_CATALOGUE.find((i) => i.routes.includes('free'));
check(m.equipTokenCosmetic(null, free.id).ok && !m.equipTokenCosmetic(null, paid.id).ok, 'equip only while entitled');
console.log(`token-catalogue: ${passed}/${passed} checks passed`);
