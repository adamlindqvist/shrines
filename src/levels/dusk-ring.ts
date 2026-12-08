import { DEFAULT_HUD } from './defaults';
import type { LevelDefinition, SceneDefinition } from './types';

/**
 * Skymningsringen: an open dusk arena for the Skuggvaktaren miniboss. Three light pillars each
 * wake from a plate; the warden must be lured into their light before it can be hurt.
 */
export const scene: SceneDefinition = {
    id: 'dusk-ring',
    name: 'Skymningsringen',
    seed: 307,
    terrain: {
        halfWidth: 14,
        halfDepth: 10.4,
        cornerRadius: 3.4,
        wallHeight: 1.78,
        clearing: {
            x: 512,
            y: 480,
            radius: [360, 330],
            innerRadius: [300, 270],
            path: { x: 512, y: 620, dx: 0, dy: 400 }
        }
    },
    backdrop: {
        size: 40,
        gradient: ['#b9a9d6', '#c6bde0', '#d7d2e8'],
        islets: 4
    },
    spawn: { x: 0, z: 7.6 },
    walkBounds: { minX: -12.8, maxX: 12.8, minZ: -9.2, maxZ: 9.2 },
    blockBounds: { minX: -12.2, maxX: 12.2, minZ: -8.6, maxZ: 8.6 },
    camera: {
        // Dusk light: dimmer and violet, but the hero, boxes and warden stay readable.
        ambient: [0.64, 0.6, 0.74],
        sun: { position: [-10, 15, -10], color: [0.96, 0.86, 0.96], intensity: 0.74, shadowDistance: 30 },
        fill: { position: [14, 9, -16], color: [0.72, 0.62, 0.92], intensity: 0.16 },
        camera: {
            position: [0, 22, 19.2],
            target: [0, 0, 0.74],
            orthoHeight: 10,
            minVisibleHalfWidth: 12,
            clearColor: [0.72, 0.68, 0.86]
        },
        follow: { x: 0.3, z: 0.25, anchorZ: 0, rate: 3 }
    },
    scenery: [
        { type: 'tree', x: -12.6, z: -8.4, scale: 1.4, rotation: 20 },
        { type: 'tree', x: 12.6, z: -8.2, scale: 1.35, rotation: -60 },
        { type: 'tree', x: 12.9, z: 8, scale: 1.3, rotation: 110 },
        { type: 'tree', x: -12.9, z: 7.8, scale: 1.4, rotation: -30 },
        { type: 'shrineDais', x: 0, z: -7.4 },
        // The arena keeps its rocks on the rim: no pockets where a box or the hero can be pinned.
        { type: 'rock', x: -13.4, z: -4.6, scale: 1.4 },
        { type: 'rock', x: 5.6, z: -9.6, scale: 1.6 },
        { type: 'rock', x: 13.4, z: 2.4, scale: 1.8 },
        { type: 'rock', x: -13.4, z: 1.8, scale: 1.5 },
        { type: 'rock', x: 6.4, z: 9.8, scale: 1.7 },
        { type: 'bushCluster', x: -6.4, z: -9.6, scale: 0.9, count: 4, spread: 1.4 },
        { type: 'bushCluster', x: 9.6, z: -6.6, scale: 0.9, count: 3, spread: 1.1 },
        { type: 'bushCluster', x: -6.8, z: 9.8, scale: 0.9, count: 4, spread: 1.4 },
        { type: 'bushCluster', x: 13.2, z: -2.6, scale: 0.8, count: 3, spread: 0.9 }
    ],
    objects: [
        // East pillar: its sun box waits close by.
        { type: 'lightPillar', id: 'east-pillar', x: 8, z: -1.5, plate: 'east-sun' },
        { type: 'plate', id: 'east-sun', symbol: 'sun', x: 10.6, z: 1.2 },
        { type: 'block', id: 'east-box', symbol: 'sun', x: 5.6, z: 4.8 },
        // West pillar: its moon box waits in the open north-west, past the pillar.
        { type: 'lightPillar', id: 'west-pillar', x: -8, z: -1.5, plate: 'west-moon' },
        { type: 'plate', id: 'west-moon', symbol: 'moon', x: -10.6, z: 1.2 },
        { type: 'block', id: 'west-box', symbol: 'moon', x: -6.8, z: -5.6 },
        // South pillar: sun first, then moon; only the second plate lights it.
        { type: 'lightPillar', id: 'south-pillar', x: 0, z: 3, plate: 'south-moon' },
        { type: 'plate', id: 'south-sun', symbol: 'sun', x: -3.6, z: 6.6 },
        {
            type: 'plate',
            id: 'south-moon',
            symbol: 'moon',
            x: 3.6,
            z: 6.6,
            requiresPlate: 'south-sun',
            showDependency: true
        },
        { type: 'block', id: 'south-sun-box', symbol: 'sun', x: -9.4, z: 6.6 },
        { type: 'block', id: 'south-moon-box', symbol: 'moon', x: 9.6, z: 6.4 },
        { type: 'portal', id: 'portal', x: 0, z: -7.4, y: 0.45, rotation: 0, locked: true },
        { type: 'warden', id: 'warden', x: 0, z: -2.4 }
    ]
};

export const level: LevelDefinition = {
    id: 'dusk-ring',
    scene: 'dusk-ring',
    hud: DEFAULT_HUD,
    text: {
        paused: 'Paus · tryck på en rörelsetangent eller klicka för att fortsätta',
        // Shown only if the closing story has already been seen.
        won: { title: 'Skuggvaktaren är besegrad!', copy: 'Ljuset har börjat återvända. Fortsättning följer…' },
        over: { title: 'Skuggan vann den här gången', copy: 'Locka in den i ljuset och försök igen – du klarar det!' }
    },
    rules: [
        {
            id: 'open-portal',
            when: { type: 'enemyDefeated', target: 'warden' },
            actions: [{ type: 'openPortal', target: 'portal' }]
        }
    ],
    completion: { type: 'portalReached', target: 'portal' }
};
