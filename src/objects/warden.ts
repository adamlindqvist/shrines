import type { Entity } from 'playcanvas';

import { appendLathe, createGeo, meshEntity } from '../rendering/geometry';
import { cylinder, node, sphere } from '../rendering/primitives';

import type { RestTransform } from './adventurer';
import type { PropContext } from './context';

/** Named parts the warden behaviour animates; telegraphs start hidden. */
export type WardenHandles = {
    entity: Entity;
    /** Squash, lift and lean pivot above the gameplay root. */
    body: Entity;
    /** Pivot of the translucent shadow shell: it bursts outward when light breaks it, then regrows. */
    veil: Entity;
    /** Golden stars circling the head while exposed and open to the sword. */
    stars: Entity;
    eyes: Entity;
    leftArm: Entity;
    rightArm: Entity;
    /** Ground ring warning of a slam, scaled to its radius in world units. */
    slamRing: Entity;
    /** Ground strip warning of a charge, one world unit long along local +Z before scaling. */
    chargeLine: Entity;
    rest: RestTransform[];
};

/** Exposed-state stars above the body, in the body's local units. */
export const WARDEN_STARS = { height: 2.45, radius: 1.15, size: 0.38 };

/** Skuggvaktaren: a broad, round shadow creature with ember eyes, facing +Z from the origin of `root`. */
export function createWarden({ palette: c, device }: PropContext, root: Entity): WardenHandles {
    const body = node(root, 'warden body');
    sphere(body, 'shadow hide', c.shadow, 0, 0.95, 0, 2.1, 1.75, 1.9);
    sphere(body, 'shadow belly', c.shadowLight, 0, 0.78, 0.42, 1.3, 1.1, 1.0);
    for (const x of [-0.55, 0.55]) sphere(body, 'stubby foot', c.plumDark, x, 0.16, 0.25, 0.62, 0.36, 0.72);
    const eyes = node(body, 'warden eyes');
    for (const x of [-0.34, 0.34]) {
        const eye = sphere(eyes, 'ember eye', c.emberEyes, x, 1.32, 0.86, 0.34, 0.2, 0.12);
        eye.setLocalEulerAngles(0, 0, x > 0 ? -12 : 12);
    }
    sphere(body, 'brow ridge', c.shadow, 0, 1.5, 0.74, 1.3, 0.26, 0.5);
    for (const x of [-0.45, 0.45]) {
        const spike = sphere(body, 'shadow crest', c.plumDark, x, 1.86, -0.1, 0.32, 0.5, 0.32);
        spike.setLocalEulerAngles(0, 0, x > 0 ? -22 : 22);
    }
    const leftArm = node(body, 'warden left arm', -1.05, 1.0, 0.1);
    const rightArm = node(body, 'warden right arm', 1.05, 1.0, 0.1);
    for (const arm of [leftArm, rightArm]) {
        sphere(arm, 'heavy arm', c.shadow, 0, -0.3, 0.05, 0.5, 0.8, 0.5);
        sphere(arm, 'shadow fist', c.shadowLight, 0, -0.72, 0.12, 0.55, 0.5, 0.55);
    }
    const veil = node(body, 'shadow veil pivot', 0, 1.0, 0);
    sphere(veil, 'shadow veil', c.shadowVeil, 0, 0, 0, 2.7, 2.35, 2.5);
    // Wide enough to circle outside the body's silhouette as seen from the raised camera.
    const stars = node(body, 'dizzy stars', 0, WARDEN_STARS.height, 0);
    for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2;
        const { radius, size } = WARDEN_STARS;
        const star = sphere(
            stars,
            'golden star',
            c.grabSelected,
            Math.cos(angle) * radius,
            0,
            Math.sin(angle) * radius,
            size
        );
        star.render!.castShadows = false;
    }
    stars.enabled = false;
    const slamRing = node(root, 'slam warning');
    const ring = createGeo();
    appendLathe(
        ring,
        [
            [0.86, 0.04],
            [1, 0.05],
            [0, 0.04]
        ],
        0,
        0,
        0,
        36
    );
    meshEntity(device, slamRing, 'violet slam ring', ring, c.telegraph, false, false);
    slamRing.enabled = false;
    const chargeLine = node(root, 'charge warning');
    cylinder(chargeLine, 'violet charge strip', c.telegraph, 0, 0.05, 0.5, 1.4, 0.02, 1).render!.castShadows = false;
    chargeLine.enabled = false;
    const rest = [body, leftArm, rightArm].map((entity) => ({
        entity,
        position: entity.getLocalPosition().clone(),
        rotation: entity.getLocalRotation().clone()
    }));
    return { entity: root, body, veil, stars, eyes, leftArm, rightArm, slamRing, chargeLine, rest };
}
