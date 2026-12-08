import type { Entity } from 'playcanvas';

import { appendLathe, createGeo, meshEntity } from '../rendering/geometry';
import { cylinder, node, sphere } from '../rendering/primitives';

import type { RestTransform } from './adventurer';
import type { PropContext } from './context';

/** Named parts the story animates; poses are offsets from `rest`. */
export type PrincessHandles = {
    entity: Entity;
    /** Bob and lean pivot above the gameplay root. */
    visual: Entity;
    /** Bell gown, swayed while walking. */
    skirt: Entity;
    /** Head and hair, tilted for nods and gasps. */
    head: Entity;
    leftArm: Entity;
    rightArm: Entity;
    rest: RestTransform[];
};

/** Princess in a rose bell gown with honey braids and a gold circlet, facing +Z from the origin of `root`. */
export function createPrincess({ palette: c, device }: PropContext, root: Entity): PrincessHandles {
    const visual = node(root, 'princess visual');
    visual.setLocalScale(1.35, 1.35, 1.35);
    const skirt = node(visual, 'gown sway pivot', 0, 0.62, 0);
    const gown = createGeo();
    appendLathe(
        gown,
        [
            [0, -0.6],
            [0.5, -0.6],
            [0.55, -0.52],
            [0.5, -0.3],
            [0.38, -0.02],
            [0.27, 0.12],
            [0, 0.14]
        ],
        0,
        0,
        0,
        22
    );
    meshEntity(device, skirt, 'rose bell gown', gown, c.gown);
    const hem = createGeo();
    appendLathe(
        hem,
        [
            [0.5, -0.6],
            [0.565, -0.56],
            [0.56, -0.47],
            [0.53, -0.45]
        ],
        0,
        0,
        0,
        22
    );
    meshEntity(device, skirt, 'blush gown hem', hem, c.gownLight);
    for (const [x, z] of [
        [0, 0.36],
        [-0.25, 0.27],
        [0.25, 0.27]
    ])
        sphere(skirt, 'gold gown stud', c.gold, x, -0.3, z, 0.07, 0.07, 0.05);

    const torso = node(visual, 'princess bodice');
    sphere(torso, 'rose bodice', c.gown, 0, 0.82, 0, 0.5, 0.42, 0.4);
    sphere(torso, 'ivory collar', c.cream, 0, 0.98, 0.04, 0.44, 0.13, 0.38);
    sphere(torso, 'gold pendant', c.gold, 0, 0.9, 0.205, 0.09, 0.1, 0.05);
    sphere(torso, 'turquoise pendant gem', c.teal, 0, 0.9, 0.232, 0.05, 0.055, 0.025);
    // A short ivory cape keeps her back silhouette distinct from the hero's hood.
    sphere(torso, 'short ivory cape', c.cream, 0, 0.86, -0.16, 0.62, 0.5, 0.32);

    const head = node(visual, 'princess head pivot', 0, 1.02, 0);
    sphere(head, 'honey hair back', c.hairGold, 0, 0.33, -0.08, 0.96, 0.9, 0.86);
    sphere(head, 'warm face', c.skin, 0, 0.27, 0.12, 0.74, 0.68, 0.6);
    const fringeLeft = sphere(head, 'side-swept fringe', c.hairGold, -0.16, 0.56, 0.3, 0.46, 0.18, 0.2);
    fringeLeft.setLocalEulerAngles(0, 0, 14);
    const fringeRight = sphere(head, 'side-swept fringe', c.hairGold, 0.2, 0.55, 0.3, 0.36, 0.16, 0.18);
    fringeRight.setLocalEulerAngles(0, 0, -18);
    for (const x of [-0.38, 0.38]) {
        sphere(head, 'framing lock', c.hairGold, x, 0.18, 0.12, 0.17, 0.42, 0.18);
        sphere(head, 'lock tip', c.hairGold, x * 1.04, -0.04, 0.12, 0.13, 0.15, 0.14);
    }
    // Two braids hang behind; each segment narrows toward a ribbon.
    for (const x of [-0.2, 0.2])
        for (let i = 0; i < 4; i++)
            sphere(
                head,
                'braid segment',
                c.hairGold,
                x,
                0.05 - i * 0.17,
                -0.38 - i * 0.03,
                0.19 - i * 0.02,
                0.2,
                0.18 - i * 0.02
            );
    for (const x of [-0.2, 0.2]) sphere(head, 'braid ribbon', c.gown, x, -0.6, -0.47, 0.13, 0.07, 0.11);
    const circlet = cylinder(head, 'gold circlet', c.gold, 0, 0.6, 0.02, 0.8, 0.05, 0.74);
    circlet.setLocalEulerAngles(-10, 0, 0);
    for (const x of [-0.14, 0, 0.14])
        sphere(head, 'circlet point', c.gold, x, x ? 0.7 : 0.74, 0.37, 0.07, x ? 0.11 : 0.15, 0.05);
    sphere(head, 'turquoise circlet gem', c.teal, 0, 0.67, 0.4, 0.085, 0.09, 0.04);
    for (const x of [-0.17, 0.17]) {
        sphere(head, 'bright eye', c.black, x, 0.3, 0.405, 0.075, 0.12, 0.035);
        sphere(head, 'eye glint', c.cream, x - 0.012, 0.325, 0.423, 0.025, 0.032, 0.012);
        sphere(head, 'warm cheek', c.cheek, x * 1.3, 0.18, 0.38, 0.11, 0.055, 0.025);
    }
    sphere(head, 'tiny nose', c.skin, 0, 0.2, 0.42, 0.09, 0.075, 0.06);
    for (const x of [-1, 0, 1]) {
        const smile = sphere(
            head,
            'little smile',
            c.brown,
            x * 0.024,
            0.115 + Math.abs(x) * 0.009,
            0.4,
            0.034,
            0.017,
            0.013
        );
        smile.setLocalEulerAngles(0, 0, x * 25);
    }

    const leftArm = node(torso, 'princess left arm', -0.3, 0.92, 0);
    const rightArm = node(torso, 'princess right arm', 0.3, 0.92, 0);
    for (const arm of [leftArm, rightArm]) {
        sphere(arm, 'puffed sleeve', c.gownLight, 0, -0.02, 0, 0.24, 0.22, 0.24);
        sphere(arm, 'slim sleeve', c.gown, 0, -0.18, 0.05, 0.17, 0.2, 0.17);
        sphere(arm, 'little hand', c.skin, 0, -0.3, 0.1, 0.16, 0.15, 0.16);
    }
    leftArm.setLocalEulerAngles(0, 0, -10);
    rightArm.setLocalEulerAngles(0, 0, 10);
    const rest = [visual, skirt, head, leftArm, rightArm].map((entity) => ({
        entity,
        position: entity.getLocalPosition().clone(),
        rotation: entity.getLocalRotation().clone()
    }));
    return { entity: root, visual, skirt, head, leftArm, rightArm, rest };
}
