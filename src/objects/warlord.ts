import type { Entity } from 'playcanvas';
import { Vec3 } from 'playcanvas';

import { createGeo, meshEntity } from '../rendering/geometry';
import type { Geo } from '../rendering/geometry';
import { node, roundedBox, sphere } from '../rendering/primitives';

import type { RestTransform } from './adventurer';
import type { PropContext } from './context';

/** Named parts the story animates; poses are offsets from `rest`. */
export type WarlordHandles = {
    entity: Entity;
    visual: Entity;
    /** Mantle pivot at the shoulders, swayed while walking. */
    cape: Entity;
    head: Entity;
    leftArm: Entity;
    /** Raised to cast the shockwave. */
    rightArm: Entity;
    leftBoot: Entity;
    rightBoot: Entity;
    rest: RestTransform[];
};

/**
 * Morvak, a broad shadow king in rounded plum armour with a crimson mantle, curled horns
 * and ember eyes; about 1.4 times the hero's height, facing +Z from the origin of `root`.
 */
export function createWarlord({ palette: c, device }: PropContext, root: Entity): WarlordHandles {
    const visual = node(root, 'warlord visual');
    visual.setLocalScale(1.5, 1.5, 1.5);
    const leftBoot = node(visual, 'warlord left boot', -0.22, 0.12, 0.02);
    const rightBoot = node(visual, 'warlord right boot', 0.22, 0.12, 0.02);
    for (const boot of [leftBoot, rightBoot]) {
        sphere(boot, 'heavy greave', c.plumDark, 0, 0.02, 0, 0.3, 0.28, 0.42);
        sphere(boot, 'greave sole', c.black, 0, -0.08, 0.02, 0.31, 0.1, 0.43);
    }
    // The mantle hangs from the shoulder line and covers only the back, flaring toward the hem.
    const cape = node(visual, 'mantle pivot', 0, 1.3, 0);
    meshEntity(device, cape, 'crimson mantle', createMantle(), c.cape);
    sphere(cape, 'high mantle collar', c.crimson, 0, 0.02, -0.26, 0.86, 0.3, 0.4);
    for (const x of [-0.36, 0.36]) sphere(cape, 'gold mantle clasp', c.gold, x, -0.02, 0.2, 0.14, 0.14, 0.08);

    const torso = node(visual, 'warlord torso');
    sphere(torso, 'armoured skirt', c.plumDark, 0, 0.42, 0, 0.82, 0.42, 0.62);
    sphere(torso, 'broad cuirass', c.plum, 0, 0.88, 0, 0.92, 0.82, 0.66);
    roundedBox(device, torso, 'gold war belt', c.gold, 0, 0.5, 0.02, 0.82, 0.1, 0.62, 0.05);
    sphere(torso, 'violet heart gem', c.duskGlow, 0, 0.92, 0.33, 0.16, 0.18, 0.06);
    sphere(torso, 'gem setting', c.gold, 0, 0.92, 0.315, 0.22, 0.24, 0.05);
    for (const x of [-0.52, 0.52]) {
        sphere(torso, 'rounded pauldron', c.plum, x, 1.22, 0, 0.48, 0.34, 0.5);
        sphere(torso, 'pauldron rim', c.gold, x * 1.02, 1.12, 0, 0.5, 0.08, 0.52);
    }

    const head = node(visual, 'warlord head pivot', 0, 1.42, 0.02);
    sphere(head, 'stern face', c.cheek, 0, 0.24, 0.08, 0.48, 0.5, 0.42);
    sphere(head, 'crimson beard', c.crimson, 0, 0.08, 0.18, 0.44, 0.32, 0.3);
    sphere(head, 'helm dome', c.plumDark, 0, 0.42, -0.02, 0.62, 0.48, 0.6);
    sphere(head, 'helm brow', c.plum, 0, 0.36, 0.16, 0.6, 0.12, 0.36);
    sphere(head, 'brow gem', c.duskGlow, 0, 0.38, 0.33, 0.08, 0.08, 0.04);
    for (const x of [-0.12, 0.12]) sphere(head, 'ember eye', c.emberEyes, x, 0.27, 0.27, 0.1, 0.055, 0.04);
    // Two smooth horns sweep out from the helm's sides and curve up to a point.
    meshEntity(device, head, 'curved horns', createHorns(), c.cream);

    const leftArm = node(torso, 'warlord left arm', -0.62, 1.1, 0);
    const rightArm = node(torso, 'warlord right arm', 0.62, 1.1, 0);
    for (const arm of [leftArm, rightArm]) {
        sphere(arm, 'armoured sleeve', c.plumDark, 0, -0.18, 0, 0.3, 0.42, 0.3);
        sphere(arm, 'gold bracer', c.gold, 0, -0.38, 0.03, 0.27, 0.12, 0.27);
        sphere(arm, 'gauntlet', c.plum, 0, -0.5, 0.06, 0.26, 0.24, 0.26);
    }
    const rest = [visual, cape, head, leftArm, rightArm, leftBoot, rightBoot].map((entity) => ({
        entity,
        position: entity.getLocalPosition().clone(),
        rotation: entity.getLocalRotation().clone()
    }));
    return { entity: root, visual, cape, head, leftArm, rightArm, leftBoot, rightBoot, rest };
}

/** Mantle shape in the visual's units: an elliptical back arc from shoulders to hem. */
const MANTLE = {
    /** Half-angle of the covered arc around the back, in radians. */
    arc: 1.45,
    length: 1.15,
    top: { rx: 0.56, rz: 0.4 },
    hem: { rx: 0.84, rz: 0.66 },
    folds: 7
};

/** Open sheet of cloth behind the body; the material is two-sided so its lining shows. */
function createMantle(): Geo {
    const g = createGeo();
    const rows = 8,
        cols = 22;
    for (let j = 0; j <= rows; j++) {
        const s = j / rows;
        const rx = MANTLE.top.rx + (MANTLE.hem.rx - MANTLE.top.rx) * s;
        const rz = MANTLE.top.rz + (MANTLE.hem.rz - MANTLE.top.rz) * s;
        for (let i = 0; i <= cols; i++) {
            const u = i / cols;
            // Angles sweep around the back (-Z); folds deepen toward the hem.
            const theta = -Math.PI / 2 + (u * 2 - 1) * MANTLE.arc;
            const fold = 1 + Math.sin(u * Math.PI * 2 * MANTLE.folds) * 0.05 * s;
            const x = Math.cos(theta) * rx * fold,
                z = Math.sin(theta) * rz * fold;
            g.p.push(x, -s * MANTLE.length, z);
            const nx = Math.cos(theta) / rx,
                nz = Math.sin(theta) / rz,
                ny = 0.25,
                len = Math.hypot(nx, ny, nz);
            g.n.push(nx / len, ny / len, nz / len);
            g.u.push(u, s);
        }
    }
    for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
            const a = j * (cols + 1) + i;
            g.i.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
        }
    return g;
}

/** Horn path in head units: from the helm side, out, then up; radius tapers to a soft tip. */
const HORN = { root: { x: 0.25, y: 0.48, z: -0.02 }, reach: 0.3, rise: 0.4, sweepBack: 0.1, radius: 0.1 };

function hornPoint(side: number, t: number) {
    const q = (t * Math.PI) / 2;
    return new Vec3(
        side * (HORN.root.x + HORN.reach * Math.sin(q)),
        HORN.root.y + HORN.rise * (1 - Math.cos(q)),
        HORN.root.z - HORN.sweepBack * t
    );
}

/** Both horns as tapered tubes swept along `hornPoint`, closed at the tip. */
function createHorns(): Geo {
    const g = createGeo();
    const rings = 12,
        segments = 10;
    for (const side of [-1, 1]) {
        const base = g.p.length / 3;
        for (let j = 0; j <= rings; j++) {
            const t = j / rings;
            const p = hornPoint(side, t);
            const tangent = hornPoint(side, Math.min(1, t + 0.01))
                .sub(hornPoint(side, Math.max(0, t - 0.01)))
                .normalize();
            const binormal = new Vec3().cross(tangent, Vec3.BACK).normalize();
            const normal = new Vec3().cross(binormal, tangent).normalize();
            const r = HORN.radius * (1 - t) ** 0.8 + 0.008;
            for (let i = 0; i <= segments; i++) {
                const a = (i / segments) * Math.PI * 2;
                const n = binormal
                    .clone()
                    .mulScalar(Math.cos(a))
                    .add(normal.clone().mulScalar(Math.sin(a)));
                g.p.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
                g.n.push(n.x, n.y, n.z);
                g.u.push(i / segments, t);
            }
        }
        for (let j = 0; j < rings; j++)
            for (let i = 0; i < segments; i++) {
                const a = base + j * (segments + 1) + i;
                g.i.push(a, a + segments + 1, a + 1, a + 1, a + segments + 1, a + segments + 2);
            }
    }
    return g;
}
