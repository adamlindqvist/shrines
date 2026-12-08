import type { Entity } from 'playcanvas';

import { appendLathe, appendPrism, createGeo, meshEntity } from '../rendering/geometry';
import { node, sphere } from '../rendering/primitives';

import type { PropContext } from './context';

export type DarkPortalHandles = {
    entity: Entity;
    /** Scaled from 0 (closed) to 1 (open). */
    door: Entity;
    /** Slowly turning inner glow. */
    swirl: Entity;
};

/** Upright oval of shadow ringed with violet light, standing on the origin of `root`. */
export function createDarkPortal({ palette: c, device }: PropContext, root: Entity): DarkPortalHandles {
    const door = node(root, 'dark portal door', 0, 0, 0);
    const ground = createGeo();
    appendLathe(
        ground,
        [
            [1.3, 0.02],
            [0, 0.03]
        ],
        0,
        0,
        0,
        24
    );
    meshEntity(device, door, 'portal ground stain', ground, c.plumDark, false, true).setLocalScale(1, 1, 0.6);
    // Sized to frame Morvak, who stands about three units tall.
    const frame = node(door, 'portal oval', 0, 1.95, 0);
    frame.setLocalScale(1.35, 1.35, 1.35);
    sphere(frame, 'shadow pane', c.plumDark, 0, 0, 0, 1.5, 2.5, 0.16);
    const swirl = node(frame, 'portal swirl', 0, 0, 0.06);
    for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2;
        sphere(
            swirl,
            'violet swirl wisp',
            c.duskGlow,
            Math.cos(angle) * 0.35,
            Math.sin(angle) * 0.55,
            0,
            0.36,
            0.2,
            0.06
        );
    }
    sphere(swirl, 'portal heart', c.duskGlow, 0, 0, 0.01, 0.3, 0.42, 0.05);
    for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2;
        sphere(frame, 'violet rim bead', c.duskGlow, Math.cos(angle) * 0.78, Math.sin(angle) * 1.27, 0, 0.2, 0.2, 0.2);
    }
    door.setLocalScale(0, 0, 0);
    return { entity: root, door, swirl };
}

/** Faceted amethyst shell, scaled from 0 to 1 around a captured character. */
export function createCrystal({ palette: c, device }: PropContext, root: Entity): Entity {
    const crystal = node(root, 'capture crystal');
    const g = createGeo();
    const facets = Array.from({ length: 6 }, (_, i) => {
        // Matches the lathe's vertex angles so the pointed cap meets the facets.
        const a = (i / 6) * Math.PI * 2;
        return [Math.cos(a) * 0.95, Math.sin(a) * 0.95];
    });
    appendPrism(g, facets, 0, 0.05, 2.6, 0);
    appendLathe(
        g,
        [
            [0.95, 2.6],
            [0, 3.4]
        ],
        0,
        0,
        0,
        6
    );
    meshEntity(device, crystal, 'translucent amethyst', g, c.crystal, false, false);
    crystal.setLocalScale(0, 0, 0);
    return crystal;
}

/** Thin violet ring that expands along the ground. */
export function createShockwave({ palette: c, device }: PropContext, root: Entity): Entity {
    const ring = node(root, 'shockwave ring');
    const g = createGeo();
    appendLathe(
        g,
        [
            [0.88, 0.04],
            [1, 0.1],
            [0.88, 0.18]
        ],
        0,
        0,
        0,
        32
    );
    meshEntity(device, ring, 'violet force ring', g, c.duskGlow, false, false);
    ring.enabled = false;
    return ring;
}
