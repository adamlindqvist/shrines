import type { HeartPickupHandles } from '../objects/heart';

import type { Point } from './puzzle';

export const HEART = {
    /** The player collects a heart within this distance of its centre. */
    pickupRadius: 0.8,
    /** Pop-in duration; the heart can be collected once it has fully appeared. */
    popTime: 0.35,
    hover: 0.6,
    bob: 0.07,
    /** Gentle yaw sway in degrees, so the heart keeps facing the camera. */
    sway: 28
};

type Drop = {
    handles: HeartPickupHandles;
    active: boolean;
    x: number;
    z: number;
    age: number;
};

/** Heart pickups dropped by defeated slimes: one per slime, waiting until collected or reset. */
export class HeartDrops {
    private readonly drops: Drop[];
    private readonly heightAt: (x: number, z: number) => number;

    constructor(handles: HeartPickupHandles[], heightAt: (x: number, z: number) => number) {
        this.heightAt = heightAt;
        this.drops = handles.map((h) => ({ handles: h, active: false, x: 0, z: 0, age: 0 }));
    }

    /** Hearts waiting on the ground, for diagnostics. */
    get waiting() {
        return this.drops.filter((d) => d.active).map((d) => ({ x: +d.x.toFixed(2), z: +d.z.toFixed(2) }));
    }

    /** Drops heart `index` at (x, z). */
    drop(index: number, x: number, z: number) {
        const d = this.drops[index];
        if (!d) return;
        d.active = true;
        d.x = x;
        d.z = z;
        d.age = 0;
        d.handles.entity.enabled = true;
        this.place(d);
        d.handles.visual.setLocalScale(0.01, 0.01, 0.01);
    }

    /** Moves waiting hearts inside `contains` by (dx, dz), so they ride platforms. */
    shift(contains: (x: number, z: number) => boolean, dx: number, dz: number) {
        for (const d of this.drops) {
            if (!d.active || !contains(d.x, d.z)) continue;
            d.x += dx;
            d.z += dz;
            this.place(d);
        }
    }

    /**
     * Animates waiting hearts and returns those the player collected this frame.
     * Hearts are collected only when `canCollect` is true (the player is missing a heart).
     */
    update(dt: number, time: number, player: Point, canCollect: boolean) {
        const collected: Point[] = [];
        this.drops.forEach((d, i) => {
            if (!d.active) return;
            d.age += dt;
            const t = Math.min(1, d.age / HEART.popTime);
            // Ease out with a gentle overshoot so the heart pops into place.
            const s = Math.max(0.01, 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2));
            const { visual } = d.handles;
            visual.setLocalScale(s, s, s);
            visual.setLocalPosition(0, HEART.hover * t + Math.sin(time * 3 + i * 1.7) * HEART.bob, 0);
            visual.setLocalEulerAngles(0, Math.sin(time * 1.8 + i * 1.3) * HEART.sway, 0);
            if (canCollect && t === 1 && Math.hypot(player.x - d.x, player.z - d.z) < HEART.pickupRadius) {
                collected.push({ x: d.x, z: d.z });
                this.hide(d);
                // Only one heart per frame; a second waits until it is still needed.
                canCollect = false;
            }
        });
        return collected;
    }

    reset() {
        for (const d of this.drops) this.hide(d);
    }

    private place(d: Drop) {
        d.handles.entity.setPosition(d.x, this.heightAt(d.x, d.z), d.z);
    }

    private hide(d: Drop) {
        d.active = false;
        d.age = 0;
        d.handles.entity.enabled = false;
        d.handles.visual.setLocalScale(1, 1, 1);
        d.handles.visual.setLocalPosition(0, 0, 0);
        d.handles.visual.setLocalEulerAngles(0, 0, 0);
    }
}
