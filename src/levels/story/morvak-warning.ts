import { DEFAULT_LIGHTING } from '../defaults';
import { scene as duskRing } from '../dusk-ring';
import type { StoryDefinition } from '../types';

/** After Återvägens glänta: Morvak meets the hero in Skymningsringen and leaves his warden behind. */
export const morvakWarning: StoryDefinition = {
    id: 'morvak-warning',
    trigger: { type: 'afterLevel', level: 'returning-glade' },
    // The arena itself, in daylight until Morvak arrives; its pillars stand dark.
    scene: {
        ...duskRing,
        camera: { ...duskRing.camera, ...DEFAULT_LIGHTING },
        objects: duskRing.objects.filter((o) => o.type === 'lightPillar')
    },
    actors: {
        warlord: { x: 0, z: -3, hidden: true },
        warden: { x: 0, z: -3, hidden: true }
    },
    names: { warlord: 'Morvak' },
    portal: { x: 0, z: -3 },
    steps: [
        { type: 'camera', x: 0, z: 2.6, zoom: 0.9, seconds: 0 },
        // The hero steps out of the last ljusport, so the film opens from its light.
        { type: 'fade', to: 'light', seconds: 0 },
        { type: 'fade', to: 'clear', seconds: 1.2 },
        // The hero stops beside the south pillar, keeping a clear view of Morvak.
        {
            type: 'parallel',
            steps: [
                { type: 'walk', actor: 'hero', to: [{ x: -1.9, z: 3.2 }], speed: 2.6 },
                { type: 'camera', x: 0, z: 1, zoom: 0.9, seconds: 2.4 }
            ]
        },
        {
            type: 'parallel',
            steps: [
                { type: 'mood', mood: 'dusk', seconds: 2 },
                { type: 'portal', open: true, seconds: 1.6 },
                { type: 'pose', actor: 'hero', pose: 'gasp', seconds: 0.4 },
                // Turn toward the portal, where Morvak will stand.
                { type: 'face', actor: 'hero', yaw: 158, seconds: 0.5 }
            ]
        },
        { type: 'appear', actor: 'warlord', yaw: 0, seconds: 0.9 },
        { type: 'walk', actor: 'warlord', to: [{ x: 0, z: -1.4 }], speed: 1.4 },
        { type: 'say', speaker: 'warlord', text: 'Så du följde ljusportarna ända hit. Envis liten väktare.' },
        { type: 'say', speaker: 'warlord', text: 'Men här tar din väg slut. Skuggvaktaren – ta hand om vår gäst.' },
        { type: 'walk', actor: 'warlord', to: [{ x: 2.8, z: -2.2 }], speed: 2 },
        { type: 'face', actor: 'warlord', yaw: -60, seconds: 0.4 },
        { type: 'pose', actor: 'warlord', pose: 'raiseHand', seconds: 0.5 },
        { type: 'appear', actor: 'warden', yaw: 0, seconds: 1.1 },
        {
            type: 'parallel',
            steps: [
                { type: 'walk', actor: 'warden', to: [{ x: 0, z: -2.4 }], speed: 1.2 },
                { type: 'vanish', actor: 'warlord', seconds: 1 }
            ]
        },
        {
            type: 'parallel',
            steps: [
                { type: 'portal', open: false, seconds: 1 },
                { type: 'pose', actor: 'hero', pose: 'rest', seconds: 0.4 },
                { type: 'walk', actor: 'hero', to: [{ x: -1.9, z: 5.6 }], speed: 2, backwards: true },
                { type: 'camera', x: 0, z: 0.6, zoom: 0.95, seconds: 1.2 }
            ]
        },
        { type: 'fade', to: 'black', seconds: 1 }
    ]
};
