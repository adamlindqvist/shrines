import { DEFAULT_LIGHTING } from '../defaults';
import type { StoryDefinition } from '../types';

/** Opening film: a walk to the overlook, then Morvak carries the princess away through a dark portal. */
export const intro: StoryDefinition = {
    id: 'intro',
    trigger: { type: 'newGame' },
    scene: {
        id: 'story-overlook',
        name: 'Utsiktskullen',
        seed: 211,
        terrain: {
            halfWidth: 13,
            halfDepth: 9.6,
            cornerRadius: 3,
            wallHeight: 1.78,
            clearing: {
                x: 560,
                y: 350,
                radius: [190, 150],
                innerRadius: [150, 115],
                path: { x: 540, y: 420, dx: -340, dy: 420 }
            }
        },
        backdrop: { size: 42, islets: 5 },
        spawn: { x: -7.6, z: 6.6 },
        walkBounds: { minX: -11.5, maxX: 11.5, minZ: -8.5, maxZ: 8.5 },
        blockBounds: { minX: -11, maxX: 11, minZ: -8, maxZ: 8 },
        camera: {
            ...DEFAULT_LIGHTING,
            camera: {
                position: [0, 22, 19.2],
                target: [0, 0, 0.74],
                orthoHeight: 10,
                minVisibleHalfWidth: 12,
                clearColor: [0.75, 0.89, 0.9]
            }
        },
        scenery: [
            { type: 'tree', x: -10.6, z: -6.4, scale: 1.5, rotation: 30 },
            { type: 'tree', x: 10.8, z: -5.6, scale: 1.45, rotation: -50 },
            { type: 'tree', x: 10.6, z: 5.9, scale: 1.4, rotation: 80 },
            { type: 'tree', x: -11.1, z: 2.2, scale: 1.35, rotation: -20 },
            { type: 'shrineDais', x: -5.8, z: -5.6 },
            { type: 'rock', x: -9.1, z: -8, scale: 2.2 },
            { type: 'rock', x: 8.8, z: -8.1, scale: 1.6 },
            { type: 'rock', x: -2.6, z: -8.5, scale: 1.3 },
            { type: 'rock', x: 11.2, z: 1.2, scale: 1.8 },
            { type: 'rock', x: 6.2, z: 7.8, scale: 2 },
            { type: 'rock', x: -11.3, z: 7.7, scale: 1.5 },
            { type: 'bushCluster', x: -10.4, z: -1.6, scale: 1, count: 4, spread: 1.2 },
            { type: 'bushCluster', x: 3.4, z: -8.4, scale: 0.9, count: 4, spread: 1.4 },
            { type: 'bushCluster', x: 10.6, z: -1.8, scale: 1, count: 3, spread: 1 },
            { type: 'bushCluster', x: 2.6, z: 7.9, scale: 0.9, count: 4, spread: 1.5 },
            { type: 'signpost', x: -4.6, z: 7.2, rotation: 15 }
        ],
        objects: []
    },
    actors: {
        princess: { x: -6.2, z: 6.1 },
        warlord: { x: 6.8, z: -2.6, rotation: -90, hidden: true }
    },
    names: { hero: 'Du', princess: 'Prinsessan Liora', warlord: 'Morvak' },
    portal: { x: 6.8, z: -2.6 },
    shrine: { x: -5.8, z: -5.6, y: 0.45 },
    steps: [
        { type: 'camera', x: -3.4, z: 2.2, zoom: 0.88, seconds: 0 },
        { type: 'fade', to: 'clear', seconds: 1.4 },
        {
            type: 'narrate',
            text: 'Där molnen vilar mot kullarna står sex gamla ljusportar. Sägnen säger att de håller ljuset i landet vid liv.'
        },
        {
            type: 'parallel',
            steps: [
                {
                    type: 'walk',
                    actor: 'princess',
                    to: [
                        { x: -4, z: 3.2 },
                        { x: 0.6, z: -1.6 }
                    ],
                    speed: 2.6
                },
                {
                    type: 'walk',
                    actor: 'hero',
                    to: [
                        { x: -5.4, z: 3.9 },
                        { x: -1, z: -0.9 }
                    ],
                    speed: 2.7
                },
                { type: 'camera', x: -0.8, z: 0.2, zoom: 0.9, seconds: 3.4 }
            ]
        },
        {
            type: 'parallel',
            steps: [
                { type: 'face', actor: 'princess', yaw: -66, seconds: 0.5 },
                { type: 'face', actor: 'hero', yaw: 114, seconds: 0.5 }
            ]
        },
        { type: 'say', speaker: 'princess', text: 'Kom, titta! Härifrån ser man ända bort till ljusportarna.' },
        {
            type: 'parallel',
            steps: [
                { type: 'face', actor: 'princess', yaw: 180, seconds: 0.6 },
                { type: 'face', actor: 'hero', yaw: 180, seconds: 0.7 }
            ]
        },
        {
            type: 'say',
            speaker: 'princess',
            text: 'När de lyser är landet tryggt. En dag ska jag besöka dem alla – med dig, förstås!'
        },
        {
            type: 'parallel',
            steps: [
                { type: 'face', actor: 'hero', yaw: 114, seconds: 0.4 },
                { type: 'pose', actor: 'hero', pose: 'nod', seconds: 0.8 }
            ]
        },
        { type: 'wait', seconds: 0.4 },
        {
            type: 'parallel',
            steps: [
                { type: 'mood', mood: 'dusk', seconds: 2.2 },
                { type: 'camera', x: 2.2, z: -0.8, zoom: 0.95, seconds: 2.2 },
                { type: 'face', actor: 'princess', yaw: 99, seconds: 0.5 },
                { type: 'pose', actor: 'princess', pose: 'gasp', seconds: 0.5 },
                { type: 'face', actor: 'hero', yaw: 98, seconds: 0.6 },
                { type: 'portal', open: true, seconds: 1.6 }
            ]
        },
        { type: 'say', speaker: 'princess', text: 'Vad… vad är det där?' },
        { type: 'appear', actor: 'warlord', yaw: -90, seconds: 0.9 },
        { type: 'walk', actor: 'warlord', to: [{ x: 4.3, z: -2.1 }], speed: 1.6 },
        { type: 'say', speaker: 'warlord', text: 'Så här uppe gömmer sig ljusets lilla väktare.' },
        { type: 'say', speaker: 'warlord', text: 'Portarnas ljus blir mitt. Och prinsessan följer med mig.' },
        { type: 'walk', actor: 'hero', to: [{ x: 2.3, z: -1.2 }], speed: 4.5 },
        { type: 'pose', actor: 'warlord', pose: 'raiseHand', seconds: 0.5 },
        {
            type: 'parallel',
            steps: [
                { type: 'shockwave', actor: 'warlord', seconds: 0.8 },
                { type: 'walk', actor: 'hero', to: [{ x: 0.2, z: -0.2 }], speed: 5, backwards: true },
                { type: 'pose', actor: 'hero', pose: 'fall', seconds: 0.45 }
            ]
        },
        {
            type: 'parallel',
            steps: [
                { type: 'capture', actor: 'princess', seconds: 1.2 },
                { type: 'pose', actor: 'warlord', pose: 'rest', seconds: 0.6 }
            ]
        },
        { type: 'say', speaker: 'princess', text: 'Följ ljusportarna! De leder dig till mig!' },
        {
            type: 'parallel',
            steps: [
                { type: 'vanish', actor: 'princess', seconds: 1.8 },
                { type: 'walk', actor: 'warlord', to: [{ x: 6.8, z: -2.6 }], speed: 1.6 }
            ]
        },
        { type: 'vanish', actor: 'warlord', seconds: 0.8 },
        {
            type: 'parallel',
            steps: [
                { type: 'portal', open: false, seconds: 1.2 },
                { type: 'mood', mood: 'day', seconds: 2.4 }
            ]
        },
        { type: 'pose', actor: 'hero', pose: 'standUp', seconds: 0.8 },
        { type: 'face', actor: 'hero', yaw: 100, seconds: 0.5 },
        { type: 'wait', seconds: 0.4 },
        // The old shrine wakes behind the hero: the same turquoise doorway that links every area.
        {
            type: 'parallel',
            steps: [
                { type: 'camera', x: -3.2, z: -1.6, zoom: 0.92, seconds: 1.8 },
                { type: 'shrineOpen' },
                { type: 'face', actor: 'hero', yaw: -115, seconds: 0.7 }
            ]
        },
        { type: 'narrate', text: 'Prinsessan är borta – men en ljusport har vaknat och visar vägen.' },
        { type: 'walk', actor: 'hero', to: [{ x: -5.8, z: -2.9 }], speed: 3.4 },
        {
            type: 'parallel',
            steps: [
                { type: 'vanish', actor: 'hero', into: 'shrine', seconds: 1 },
                { type: 'fade', to: 'light', seconds: 1.3 }
            ]
        },
        { type: 'narrate', text: 'Ditt äventyr börjar.' }
    ]
};
