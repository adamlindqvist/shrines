import { WARDEN_STARS } from '../objects/warden';
import type { WardenHandles } from '../objects/warden';

import type { Collision } from './collision';
import type { LightPillar } from './light-pillars';
import { PLAYER } from './player';
import type { SlimeTarget } from './slimes';

/** Skuggvaktaren tuning: distances in world units, times in gameplay seconds. */
export const WARDEN = {
    phases: 3,
    hitsPerPhase: 3,
    radius: 0.95,
    /** Pause before the first attack, so the player can take in the arena. */
    wakeDelay: 1.5,
    chaseSpeed: 1.5,
    /** Extra chase speed for each cleared phase. */
    speedPerPhase: 0.25,
    /** Exponential turn rate toward the player while chasing. */
    turnRate: 6,
    slam: { reach: 2.1, windup: 0.8, radius: 2.3, recover: 0.75, cooldown: 1.4 },
    /** Charges unlock once this many phases are cleared. */
    charge: {
        fromPhase: 1,
        minRange: 4,
        maxRange: 8,
        windup: 0.9,
        speed: 9,
        duration: 1.1,
        recover: 0.6,
        cooldown: 3.2
    },
    /** The veil bursts outward this long when light breaks it, and regrows this long afterwards. */
    veilBurst: 0.3,
    veilRegrow: 0.4,
    /** Time out of the veil after stepping into light. */
    exposed: 4.5,
    /** A blocked charge leaves it wobbling this long; running into a wall a little less. */
    dazed: 1.2,
    wallDaze: 0.8,
    /** Brief immunity after each blow, matching the sword's rhythm. */
    hitGrace: 0.3,
    deathTime: 1.4
};

export type WardenMode =
    'chase' | 'slamWindup' | 'recover' | 'chargeWindup' | 'charge' | 'dazed' | 'exposed' | 'dying' | 'defeated';

/** What happened this frame, for effects and drops. */
export type WardenEvent =
    | 'slam'
    | 'blocked'
    | 'struckPlayer'
    | 'wall'
    /** A charge came to a stop, however it ended. */
    | 'chargeLanded'
    | 'exposed'
    | 'veiled'
    | 'phaseCleared'
    | 'defeated';

const smooth = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
};

/**
 * The miniboss: veiled in shadow it cannot be hurt, so the player lures it into a lit pillar's
 * pool. Each of its attacks shows a ground warning for its whole wind-up.
 */
export class WardenController {
    x = 0;
    z = 0;
    /** Facing in radians, `atan2(x, z)`. */
    heading = 0;
    mode: WardenMode = 'chase';
    hp = WARDEN.phases * WARDEN.hitsPerPhase;
    /** Cleared phases. */
    phase = 0;
    phaseHits = 0;
    /** Countdown for the current mode. */
    timer = 0;
    private cool = 0;
    private grace = 0;
    private wake = WARDEN.wakeDelay;
    private chargeX = 0;
    private chargeZ = 1;
    private exposing: LightPillar | null = null;
    /** Seconds since the veil came back, for its regrow; starts settled. */
    private regrow = WARDEN.veilRegrow;
    private events: WardenEvent[] = [];

    readonly id: string;
    private readonly home: { x: number; z: number };
    private readonly handles: WardenHandles;
    private readonly collision: Collision;

    constructor(id: string, handles: WardenHandles, collision: Collision) {
        this.id = id;
        this.handles = handles;
        this.collision = collision;
        const p = handles.entity.getPosition();
        this.home = { x: p.x, z: p.z };
        this.reset();
    }

    get defeated() {
        return this.hp === 0;
    }

    /** Hurtable now: only while exposed and out of post-hit grace. */
    get vulnerable() {
        return this.mode === 'exposed' && this.grace === 0;
    }

    /** A living, solid body for the sword and for gates. */
    get alive() {
        return this.hp > 0;
    }

    /**
     * A sword blow landed. Returns `hit` when it hurt, `bounce` when the veil turned it aside,
     * or null during grace.
     */
    strike(): 'hit' | 'bounce' | null {
        if (!this.alive || this.grace > 0) return null;
        this.grace = WARDEN.hitGrace;
        if (this.mode !== 'exposed') return 'bounce';
        this.hp--;
        this.phaseHits++;
        if (this.phaseHits >= WARDEN.hitsPerPhase) {
            this.phaseHits = 0;
            this.phase++;
            this.exposing?.spend();
            this.exposing = null;
            if (this.hp === 0) {
                this.enter('dying', WARDEN.deathTime);
                this.events.push('defeated');
            } else {
                this.enter('recover', 0.6);
                this.cool = 1.5;
                this.regrow = 0;
                this.events.push('phaseCleared');
            }
        }
        return 'hit';
    }

    /** Advances behaviour and pose; returns the frame's events. */
    update(dt: number, time: number, target: SlimeTarget, pillars: readonly LightPillar[]) {
        const events = this.events;
        this.events = [];
        if (this.mode === 'defeated') return events;
        this.timer = Math.max(0, this.timer - dt);
        this.cool = Math.max(0, this.cool - dt);
        this.grace = Math.max(0, this.grace - dt);
        this.wake = Math.max(0, this.wake - dt);
        this.regrow += dt;
        const p = target.entity.getPosition();
        const ex = p.x - this.x,
            ez = p.z - this.z,
            d = Math.hypot(ex, ez);
        switch (this.mode) {
            case 'dying':
                if (this.timer === 0) {
                    this.mode = 'defeated';
                    this.handles.entity.enabled = false;
                }
                break;
            case 'chase': {
                const want = Math.atan2(ex, ez);
                const turn = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
                this.heading += turn * (1 - Math.exp(-WARDEN.turnRate * dt));
                if (d > WARDEN.slam.reach * 0.7) {
                    const speed = WARDEN.chaseSpeed + this.phase * WARDEN.speedPerPhase;
                    this.move((ex / d) * speed * dt, (ez / d) * speed * dt);
                }
                if (this.cool > 0 || this.wake > 0) break;
                const { charge, slam } = WARDEN;
                if (d < slam.reach) this.enter('slamWindup', slam.windup);
                else if (this.phase >= charge.fromPhase && d > charge.minRange && d < charge.maxRange) {
                    // The direction locks as the warning appears, so stepping aside always works.
                    this.chargeX = ex / d;
                    this.chargeZ = ez / d;
                    this.heading = Math.atan2(ex, ez);
                    this.enter('chargeWindup', charge.windup);
                }
                break;
            }
            case 'slamWindup':
                if (this.timer > 0) break;
                events.push('slam');
                if (d < WARDEN.slam.radius + PLAYER.radius && target.canBeHit())
                    events.push(target.hit(ex, ez, d) ? 'blocked' : 'struckPlayer');
                this.enter('recover', WARDEN.slam.recover);
                this.cool = WARDEN.slam.cooldown;
                break;
            case 'chargeWindup':
                if (this.timer === 0) this.enter('charge', WARDEN.charge.duration);
                break;
            case 'charge': {
                const step = WARDEN.charge.speed * dt;
                const moved = this.move(this.chargeX * step, this.chargeZ * step);
                const reach = WARDEN.radius + PLAYER.radius + 0.15;
                if (d < reach && target.canBeHit()) {
                    if (target.hit(ex, ez, d)) {
                        events.push('blocked');
                        this.enter('dazed', WARDEN.dazed);
                    } else {
                        events.push('struckPlayer');
                        this.enter('recover', WARDEN.charge.recover);
                    }
                    this.cool = WARDEN.charge.cooldown;
                } else if (moved < step * 0.5) {
                    events.push('wall');
                    this.enter('dazed', WARDEN.wallDaze);
                    this.cool = WARDEN.charge.cooldown;
                } else if (this.timer === 0) {
                    this.enter('recover', WARDEN.charge.recover);
                    this.cool = WARDEN.charge.cooldown;
                }
                if (this.mode !== 'charge') events.push('chargeLanded');
                break;
            }
            case 'recover':
            case 'dazed':
                if (this.timer === 0) this.mode = 'chase';
                break;
            case 'exposed':
                if (this.timer === 0) {
                    this.exposing?.rest();
                    this.exposing = null;
                    this.phaseHits = 0;
                    events.push('veiled');
                    this.regrow = 0;
                    this.enter('recover', 0.5);
                }
                break;
        }
        // Light burns the veil away wherever the warden stands, even mid-attack.
        if (this.alive && this.mode !== 'exposed') {
            const light = pillars.find((pillar) => pillar.contains(this.x, this.z, WARDEN.radius * 0.4));
            if (light) {
                this.exposing = light;
                this.enter('exposed', WARDEN.exposed);
                events.push('exposed');
            }
        }
        this.animate(time);
        return events;
    }

    /**
     * Steps back up to `distance` along (dx, dz), respecting collision. Used when the hero is
     * pressed against an obstacle and cannot be eased out, so the warden never pins them.
     */
    giveWay(dx: number, dz: number, distance: number) {
        const d = Math.hypot(dx, dz);
        if (!this.alive || d < 1e-6 || distance <= 0) return;
        this.move((dx / d) * distance, (dz / d) * distance);
    }

    reset() {
        this.x = this.home.x;
        this.z = this.home.z;
        this.heading = 0;
        this.mode = 'chase';
        this.hp = WARDEN.phases * WARDEN.hitsPerPhase;
        this.phase = 0;
        this.phaseHits = 0;
        this.timer = 0;
        this.cool = 0;
        this.grace = 0;
        this.wake = WARDEN.wakeDelay;
        this.chargeX = 0;
        this.chargeZ = 1;
        this.exposing = null;
        this.events = [];
        const { entity, rest, veil, slamRing, chargeLine } = this.handles;
        entity.enabled = true;
        entity.setLocalScale(1, 1, 1);
        veil.enabled = true;
        veil.setLocalScale(1, 1, 1);
        this.regrow = WARDEN.veilRegrow;
        this.handles.stars.enabled = false;
        slamRing.enabled = false;
        chargeLine.enabled = false;
        for (const pose of rest) {
            pose.entity.setLocalPosition(pose.position);
            pose.entity.setLocalRotation(pose.rotation);
        }
        this.animate(0);
    }

    diagnostics() {
        return {
            id: this.id,
            x: +this.x.toFixed(2),
            z: +this.z.toFixed(2),
            mode: this.mode,
            hp: this.hp,
            phase: this.phase,
            phaseHits: this.phaseHits,
            /** Veil size, 0 while it is gone. */
            veil: this.handles.veil.enabled ? +this.handles.veil.getLocalScale().x.toFixed(2) : 0
        };
    }

    private enter(mode: WardenMode, seconds: number) {
        this.mode = mode;
        this.timer = seconds;
    }

    /** Moves with collision; returns the distance actually travelled. */
    private move(dx: number, dz: number) {
        const safe = this.collision.resolve(this.x + dx, this.z + dz, WARDEN.radius);
        if (!this.collision.canTravel(this, safe) || this.collision.isWater(safe.x, safe.z)) return 0;
        const moved = Math.hypot(safe.x - this.x, safe.z - this.z);
        this.x = safe.x;
        this.z = safe.z;
        return moved;
    }

    /** Pose, veil and warnings all read from the current mode and its timer. */
    private animate(time: number) {
        const { entity, body, veil, stars, eyes, leftArm, rightArm, slamRing, chargeLine } = this.handles;
        if (this.mode === 'defeated') return;
        entity.setPosition(this.x, this.collision.heightAt(this.x, this.z), this.z);
        entity.setEulerAngles(0, (this.heading * 180) / Math.PI, 0);
        const breathe = Math.sin(time * 2.2) * 0.03;
        let lift = 0,
            sy = 1 + breathe,
            lean = 0,
            roll = 0,
            arms = 0;
        const { slam, charge } = WARDEN;
        switch (this.mode) {
            case 'slamWindup': {
                const k = smooth(1 - this.timer / slam.windup);
                lift = 0.45 * k;
                sy = 1 + 0.14 * k;
                arms = 150 * k;
                break;
            }
            case 'recover': {
                // The first moments after a slam squash down, then settle.
                const k = smooth(this.timer / slam.recover);
                sy = 1 - 0.2 * k;
                break;
            }
            case 'chargeWindup': {
                const k = smooth(1 - this.timer / charge.windup);
                lean = -14 * k;
                sy = 1 - 0.12 * k;
                arms = -30 * k;
                break;
            }
            case 'charge':
                lean = 16;
                arms = -50;
                break;
            case 'dazed':
                roll = Math.sin(time * 14) * 14 * Math.min(1, this.timer / 0.4);
                break;
            case 'exposed':
                roll = Math.sin(time * 6) * 9;
                sy = 0.92 + Math.sin(time * 4) * 0.04;
                break;
            case 'dying': {
                const k = this.timer / WARDEN.deathTime;
                entity.setLocalScale(Math.max(0.01, k), Math.max(0.01, k * (1.6 - k)), Math.max(0.01, k));
                roll = Math.sin(time * 20) * 10 * k;
                break;
            }
        }
        body.setLocalPosition(0, lift, 0);
        body.setLocalScale(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
        body.setLocalEulerAngles(lean, 0, roll);
        leftArm.setLocalEulerAngles(-arms, 0, -arms * 0.15);
        rightArm.setLocalEulerAngles(-arms, 0, arms * 0.15);
        // Light bursts the veil outward and it vanishes; once it returns it swells back from nothing.
        const exposedFor = this.mode === 'exposed' ? WARDEN.exposed - this.timer : Infinity;
        if (exposedFor < WARDEN.veilBurst) {
            veil.enabled = true;
            const s = 1 + 0.5 * smooth(exposedFor / WARDEN.veilBurst);
            veil.setLocalScale(s, s, s);
        } else if (this.mode === 'exposed' || this.mode === 'dying') veil.enabled = false;
        else {
            veil.enabled = true;
            const s = Math.max(0.01, smooth(this.regrow / WARDEN.veilRegrow));
            veil.setLocalScale(s, s, s);
        }
        // Circling golden stars say "open to the sword" for as long as it lasts.
        stars.enabled = this.mode === 'exposed';
        if (stars.enabled) {
            stars.setLocalEulerAngles(0, time * 200, 0);
            stars.setLocalPosition(0, WARDEN_STARS.height + Math.sin(time * 5) * 0.08, 0);
        }
        eyes.setLocalScale(1, this.mode === 'exposed' ? 0.55 : 1, 1);
        // Flashes after a blow, like the slimes.
        body.enabled = !(this.grace > 0 && this.mode === 'exposed' && Math.floor(time * 18) % 2 === 0);
        slamRing.enabled = this.mode === 'slamWindup';
        if (slamRing.enabled) {
            const r = slam.radius * (0.35 + 0.65 * smooth(1 - this.timer / slam.windup));
            slamRing.setLocalScale(r, 1, r);
        }
        chargeLine.enabled = this.mode === 'chargeWindup';
        if (chargeLine.enabled) {
            const length = charge.speed * charge.duration * smooth(1 - this.timer / charge.windup);
            chargeLine.setLocalScale(1, 1, Math.max(0.01, length));
        }
    }
}
