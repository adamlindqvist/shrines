import type { Entity } from 'playcanvas';

import { appendPrism, appendSphere, createGeo, meshEntity } from '../rendering/geometry';
import { node, sphere } from '../rendering/primitives';

import type { PropContext } from './context';

export type HeartPickupHandles = {
    /** Ground root, moved to where the heart drops. Starts disabled. */
    entity: Entity;
    /** Hover pivot: popped, bobbed and spun by the heart behaviour. */
    visual: Entity;
};

/** Plump strawberry heart hovering above the origin of `root`, hidden until dropped. */
export function createHeartPickup({ device, palette }: PropContext, root: Entity): HeartPickupHandles {
    const visual = node(root, 'heart hover');
    // Leans back so its face reads from the raised gameplay camera.
    const tilt = node(visual, 'heart tilt');
    tilt.setLocalEulerAngles(-40, 0, 0);
    // Built flat in X/Z, then stood upright so its point faces the ground.
    const face = node(tilt, 'heart face');
    face.setLocalEulerAngles(-90, 0, 0);
    face.setLocalScale(1.6, 1.6, 1.6);
    const g = createGeo();
    for (const x of [-0.12, 0.12]) appendSphere(g, x, 0, 0.07, 0.16, 0.11, 0.16, 18, 12);
    appendPrism(
        g,
        [
            [-0.27, 0.03],
            [-0.2, -0.09],
            [0, -0.31],
            [0.2, -0.09],
            [0.27, 0.03]
        ],
        0,
        -0.08,
        0.08,
        0
    );
    meshEntity(device, face, 'strawberry heart', g, palette.pink);
    sphere(face, 'heart glint', palette.cream, -0.13, -0.1, 0.13, 0.07, 0.03, 0.06);
    root.enabled = false;
    return { entity: root, visual };
}
