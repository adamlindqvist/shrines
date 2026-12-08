import type { LightPillarDefinition } from '../levels/types';
import { LIGHT_PILLAR } from '../objects/light-pillar';
import type { LightPillarHandles } from '../objects/light-pillar';

/** Light pool timing in gameplay seconds. */
export const PILLAR = {
    /** Pool growth or fade time. */
    bloom: 0.45,
    /** A pillar that exposed the warden without finishing a phase rests this long before relighting. */
    cooldown: 3
};

/**
 * `dark` until its plate is active, then `lit`. Exposing the warden either spends the pillar
 * (phase cleared) or sends it `cooling` for `PILLAR.cooldown`, after which it relights.
 */
export type PillarState = 'dark' | 'lit' | 'cooling' | 'spent';

export class LightPillar {
    state: PillarState = 'dark';
    /** Pool size 0–1, eased toward the state. */
    glow = 0;
    private cool = 0;
    readonly definition: LightPillarDefinition;
    private readonly handles: LightPillarHandles;

    constructor(definition: LightPillarDefinition, handles: LightPillarHandles) {
        this.definition = definition;
        this.handles = handles;
        this.reset();
    }

    get lit() {
        return this.state === 'lit';
    }

    /** True when (x, z) is inside the lit pool, allowing `margin` for a body's radius. */
    contains(x: number, z: number, margin = 0) {
        const { x: px, z: pz } = this.definition;
        return this.lit && Math.hypot(x - px, z - pz) < LIGHT_PILLAR.poolRadius + margin;
    }

    /** The warden finished a phase in this light. */
    spend() {
        this.state = 'spent';
    }

    /** The warden escaped before the phase ended: dim for a moment, then relight. */
    rest() {
        if (this.state !== 'lit') return;
        this.state = 'cooling';
        this.cool = PILLAR.cooldown;
    }

    update(dt: number, plateActive: boolean) {
        if (this.state === 'cooling') {
            this.cool = Math.max(0, this.cool - dt);
            if (this.cool === 0) this.state = 'dark';
        }
        if (this.state === 'dark' && plateActive) this.state = 'lit';
        const target = this.lit ? 1 : 0;
        this.glow += Math.sign(target - this.glow) * Math.min(Math.abs(target - this.glow), dt / PILLAR.bloom);
        this.apply();
    }

    reset() {
        this.state = 'dark';
        this.glow = 0;
        this.cool = 0;
        this.apply();
    }

    private apply() {
        const { crystalDim, crystalLit, pool } = this.handles;
        crystalLit.enabled = this.lit;
        crystalDim.enabled = !this.lit;
        pool.enabled = this.glow > 0;
        // Ease out so the light spreads quickly and settles softly.
        const s = 1 - (1 - this.glow) ** 3;
        pool.setLocalScale(s, 1, s);
    }
}
