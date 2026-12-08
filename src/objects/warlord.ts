import type { Entity } from 'playcanvas';

import { appendLathe, createGeo, meshEntity } from '../rendering/geometry';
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
    const cape = node(visual, 'mantle pivot', 0, 1.3, -0.2);
    const mantle = createGeo();
    appendLathe(
        mantle,
        [
            [0, -1.22],
            [0.72, -1.2],
            [0.66, -0.95],
            [0.5, -0.4],
            [0.34, 0]
        ],
        0,
        0,
        0,
        18
    );
    const mantleMesh = meshEntity(device, cape, 'crimson mantle', mantle, c.crimson);
    mantleMesh.setLocalScale(1, 1, 0.55);
    mantleMesh.setLocalPosition(0, 0, -0.08);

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
    // Short horns curl outward and up in three shrinking segments.
    for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
            const horn = sphere(
                head,
                'curled horn',
                c.cream,
                side * (0.3 + i * 0.1),
                0.58 + i * 0.1 - (i === 2 ? 0.04 : 0),
                0.02 - i * 0.03,
                0.15 - i * 0.03,
                0.22 - i * 0.04,
                0.14 - i * 0.03
            );
            horn.setLocalEulerAngles(0, 0, -side * (30 + i * 25));
        }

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
