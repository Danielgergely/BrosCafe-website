// The strip image on the Apple pass and the hero banner on the Google card. backend/app/wallet/artwork.py draws them
// with Pillow; Workers have none, so scripts/render_wallet_art.py renders every image with that same code once and
// they are served from R2 (MEDIA, under wallet-art/). The bytes are the ones Python produces.
import type { App } from '../http';
import type { Doc } from '../db';
import { cardStage } from '../services/plant';

export const TIERS = ['base', 'bronze', 'silver', 'gold', 'diamond'] as const;
const PREFIX = 'wallet-art';
/** v2 ("C softer", scripts/render_wallet_art_v2.py): cards up to this length, per plant variant. Longer cards stay v1. */
export const V2_MAX_REQUIRED = 12;
export const V2_VARIANTS = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'off'];

/** The v2 picture for this member and card length ('p0'..'p8' = plant stage, 'off' = plant hidden), or null for v1. */
export function variantOf(member: Doc, required: number): string | null {
  if (Math.max(0, required) > V2_MAX_REQUIRED) return null;
  const stage = cardStage(member);
  return stage === null ? 'off' : `p${stage}`;
}

/**
 * The rendered file that holds this state. An unknown tier draws as base; stamps beyond `required` fill every
 * circle, exactly as stamps == required; required 0 draws no circles at all. So these collapse onto one image.
 */
function key(kind: 'strip' | 'hero', tier: string, stamps: number, required: number, suffix = '', variant: string | null = null) {
  const t = (TIERS as readonly string[]).includes(tier) ? tier : 'base';
  const r = Math.max(0, required);
  const s = r === 0 ? 0 : Math.min(Math.max(0, stamps), r);
  if (variant && r <= V2_MAX_REQUIRED && V2_VARIANTS.includes(variant)) return `${PREFIX}/v2/${kind}/${t}/${variant}/${s}-${r}${suffix}.png`;
  return `${PREFIX}/${kind}/${t}/${s}-${r}${suffix}.png`;
}

async function load(app: App, k: string): Promise<Uint8Array> {
  const obj = await app.env.MEDIA.get(k);
  if (!obj) throw new Error(`wallet artwork missing from R2: ${k} (run scripts/render_wallet_art.py and upload)`);
  return new Uint8Array(await obj.arrayBuffer());
}

export function strip(app: App, tier: string, stamps: number, required: number, scale = 1, variant: string | null = null) {
  return load(app, key('strip', tier, stamps, required, scale === 1 ? '' : `@${scale}x`, variant));
}

export function hero(app: App, tier: string, stamps: number, required: number, variant: string | null = null) {
  return load(app, key('hero', tier, stamps, required, '', variant));
}
