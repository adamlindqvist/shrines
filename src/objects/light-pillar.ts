import type { Entity } from 'playcanvas';

import { appendLathe, createGeo, meshEntity } from '../rendering/geometry';
import { cylinder, node, sphere } from '../rendering/primitives';

import type { PropContext } from './context';

/** Pillar proportions in world units. */
export const LIGHT_PILLAR = { radius: 0.5, height: 2.1, poolRadius: 2.4 };

export type LightPillarHandles = {
    entity: Entity;
    /** Crystal shown while dark or spent. */
    crystalDim: Entity;
    /** Glowing crystal and soft beam shown while lit. */
    crystalLit: Entity;
    /** Ground light pool, scaled 0–1 as it lights or fades. */
    pool: Entity;
};

/** Stone pillar crowned with a crystal; when lit it pours a pool of light around its base. */
export function createLightPillar({ palette: c, device }: PropContext, root: Entity): LightPillarHandles {
    const { radius, height, poolRadius } = LIGHT_PILLAR;
    const stone = createGeo();
    appendLathe(
        stone,
        [
            [0, 0],
            [radius + 0.14, 0],
            [radius + 0.12, 0.2],
            [radius, 0.26],
            [radius - 0.06, height - 0.3],
            [radius + 0.08, height - 0.2],
            [radius + 0.06, height - 0.08],
            [0, height - 0.08]
        ],
        0,
        0,
        0,
        8
    );
    meshEntity(device, root, 'pillar stone', stone, c.stone);
    cylinder(root, 'sandstone band', c.sandstone, 0, height * 0.55, 0, radius * 2.04, 0.12, radius * 2.04);
    const crystalAt = height + 0.28;
    const crystalDim = node(root, 'sleeping crystal', 0, crystalAt, 0);
    const crystalLit = node(root, 'lit crystal', 0, crystalAt, 0);
    for (const [pivot, material] of [
        [crystalDim, c.tealDark],
        [crystalLit, c.pillarLit]
    ] as const) {
        const gem = sphere(pivot, 'pillar crystal', material, 0, 0, 0, 0.42, 0.62, 0.42);
        gem.setLocalEulerAngles(0, 45, 0);
    }
    cylinder(
        crystalLit,
        'soft light beam',
        c.lightPool,
        0,
        -crystalAt / 2,
        0,
        0.5,
        crystalAt,
        0.5
    ).render!.castShadows = false;
    crystalLit.enabled = false;
    const pool = node(root, 'light pool');
    const disc = createGeo();
    appendLathe(
        disc,
        [
            [poolRadius, 0.03],
            [0, 0.04]
        ],
        0,
        0,
        0,
        36
    );
    meshEntity(device, pool, 'warm light pool', disc, c.lightPool, false, false);
    pool.setLocalScale(0, 1, 0);
    pool.enabled = false;
    return { entity: root, crystalDim, crystalLit, pool };
}
