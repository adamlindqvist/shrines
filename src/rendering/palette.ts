import { BLEND_NORMAL, CULLFACE_NONE } from 'playcanvas';

import type { SceneResources } from './resources';

/** The shared storybook material set used by props and characters. */
export function createPalette(resources: SceneResources) {
    const mat = resources.material.bind(resources);
    // Dedicated cue materials keep the block highlight bright without altering other props.
    const grabHint = mat('ivory grab glow', '#fff0b9', 80, 0.3);
    grabHint.emissive.copy(grabHint.diffuse);
    grabHint.emissiveIntensity = 2.4;
    grabHint.update();
    const grabSelected = mat('gold held glow', '#ffd45e', 85, 0.35);
    grabSelected.emissive.copy(grabSelected.diffuse);
    grabSelected.emissiveIntensity = 3.2;
    grabSelected.update();
    const portalGlow = mat('portal glow', '#63e3d4', 70, 0.2);
    portalGlow.emissive.copy(portalGlow.diffuse);
    portalGlow.emissiveIntensity = 1.4;
    portalGlow.update();
    const portalLight = mat('portal swirl', '#fff6dc', 70, 0.2);
    portalLight.emissive.copy(portalLight.diffuse);
    portalLight.emissiveIntensity = 1.8;
    portalLight.update();
    // Portal-only materials keep the doorway soft without dimming ferry and pier cues.
    const portalVeil = mat('soft turquoise portal veil', '#39bfb2', 12);
    portalVeil.emissive.copy(portalVeil.diffuse);
    portalVeil.emissiveIntensity = 0.55;
    portalVeil.update();
    const portalThread = mat('ivory portal threads', '#fff0c9', 12);
    portalThread.emissive.copy(portalThread.diffuse);
    portalThread.emissiveIntensity = 0.8;
    portalThread.update();
    const guardMaterial = (name: string, opacity: number) => {
        const m = mat(name, '#fff0b9');
        m.useLighting = false;
        m.emissive.copy(m.diffuse);
        m.diffuse.set(0, 0, 0);
        m.opacity = opacity;
        m.blendType = BLEND_NORMAL;
        m.cull = CULLFACE_NONE;
        m.depthWrite = false;
        m.update();
        return m;
    };
    const glow = (name: string, hex: string, intensity: number) => {
        const m = mat(name, hex, 60, 0.2);
        m.emissive.copy(m.diffuse);
        m.emissiveIntensity = intensity;
        m.update();
        return m;
    };
    // Two-sided cloth so an open mantle shows its lining from any angle.
    const cape = mat('crimson mantle', '#b8384c', 10);
    cape.cull = CULLFACE_NONE;
    cape.twoSidedLighting = true;
    cape.update();
    // Translucent story crystal; unlit so dusk lighting never muddies it.
    const crystal = mat('amethyst crystal', '#c99bff');
    crystal.useLighting = false;
    crystal.emissive.copy(crystal.diffuse);
    crystal.diffuse.set(0, 0, 0);
    crystal.opacity = 0.5;
    crystal.blendType = BLEND_NORMAL;
    crystal.depthWrite = false;
    crystal.update();
    /** Unlit translucent glow for veils, telegraphs and light pools. */
    const veil = (name: string, hex: string, opacity: number) => {
        const m = mat(name, hex);
        m.useLighting = false;
        m.emissive.copy(m.diffuse);
        m.diffuse.set(0, 0, 0);
        m.opacity = opacity;
        m.blendType = BLEND_NORMAL;
        m.cull = CULLFACE_NONE;
        m.depthWrite = false;
        m.update();
        return m;
    };
    return {
        shieldVeil: guardMaterial('ivory shield veil', 0.25),
        shieldRim: guardMaterial('golden shield outline', 1),
        blockStone: [
            mat('turquoise stone', '#27bcb7', 25, 0.08),
            mat('turquoise stone light facets', '#2bc1bb', 25, 0.08),
            mat('turquoise stone shaded facets', '#25b7b2', 25, 0.08)
        ],
        blockRecess: mat('deep turquoise carving', '#087d79', 15),
        grabHint,
        grabSelected,
        portalVeil,
        portalThread,
        portalGlow,
        portalLight,
        bark: mat('warm bark', '#9c6530'),
        barkLight: mat('cut timber', '#d6ab6c'),
        leaf: mat('clover leaves', '#5ca936'),
        leafLight: mat('sunlit leaves', '#86c740'),
        leafDark: mat('deep foliage', '#3a8130'),
        stone: mat('warm grey stone', '#c4bcb0', 12),
        paving: mat('pale paving', '#d3cdc2', 14),
        teal: mat('turquoise enamel', '#45d3c4', 46, 0.13),
        tealDark: mat('turquoise inset', '#24a89e', 40, 0.1),
        gold: mat('sunshine gold', '#f7bd2c', 60, 0.2),
        cream: mat('warm ivory', '#f6e2b2'),
        sandstone: mat('sun plinth', '#dcb172', 22),
        brown: mat('chest wood', '#b5762c', 28),
        terra: mat('terracotta', '#dd8450', 34, 0.09),
        black: mat('warm ink', '#33241f'),
        pink: mat('strawberry slime', '#ff8b90', 52, 0.16),
        cloth: mat('soft turquoise cloth', '#39bfb2', 8),
        clothLight: mat('hood piping', '#75d8c7', 8),
        clothDark: mat('hood lining', '#248e87', 8),
        cheek: mat('warm rosy cheeks', '#e9a18b', 8),
        skin: mat('peach face', '#f6c084'),
        boot: mat('chocolate boots', '#6b472a'),
        silver: mat('sword silver', '#d5e3e6', 62, 0.25),
        foam: mat('river foam', '#c9f1fb', 60, 0.2),
        // Story cast: the princess's gown and hair, Morvak's armour and the dark portal.
        gown: mat('rose gown', '#ff9fb0', 20, 0.06),
        gownLight: mat('blush gown trim', '#ffd0d6', 20, 0.06),
        hairGold: mat('honey braids', '#f0b545', 30, 0.08),
        plum: mat('plum armour', '#5e3b73', 48, 0.18),
        plumDark: mat('shadow plum', '#36214a', 30, 0.1),
        crimson: mat('crimson trim', '#b8384c', 10),
        cape,
        emberEyes: glow('ember eyes', '#ffd45e', 3),
        duskGlow: glow('dusk violet glow', '#b77cff', 1.6),
        crystal,
        // Skuggvaktaren and the light pillars that break its veil.
        shadow: mat('shadow hide', '#3a2650', 24, 0.08),
        shadowLight: mat('shadow belly', '#5b3d78', 24, 0.08),
        shadowVeil: veil('shadow veil', '#9a62e6', 0.32),
        telegraph: veil('violet warning', '#e08cff', 0.5),
        lightPool: veil('pillar light pool', '#fff0b0', 0.3),
        pillarLit: glow('pillar crystal lit', '#fff2b8', 2.2)
    };
}

export type Palette = ReturnType<typeof createPalette>;
