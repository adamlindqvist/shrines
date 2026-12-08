import { DEFAULT_LIGHTING } from '../defaults';
import { scene as duskRing } from '../dusk-ring';
import type { StoryDefinition } from '../types';

/** After Skymningsringen: daylight returns, Liora calls through the ljusport, and the chapter closes. */
export const lightReturns: StoryDefinition = {
    id: 'light-returns',
    trigger: { type: 'afterLevel', level: 'dusk-ring' },
    scene: {
        ...duskRing,
        spawn: { x: 0, z: -1.2 },
        camera: { ...duskRing.camera, ...DEFAULT_LIGHTING },
        objects: duskRing.objects.filter((o) => o.type === 'lightPillar')
    },
    actors: {},
    names: { princess: 'Prinsessan Liora' },
    portal: { x: 0, z: -3 },
    shrine: { x: 0, z: -7.4, y: 0.45 },
    steps: [
        { type: 'camera', x: 0, z: -1.6, zoom: 0.9, seconds: 0 },
        { type: 'mood', mood: 'dusk', seconds: 0 },
        { type: 'face', actor: 'hero', yaw: 180, seconds: 0 },
        { type: 'fade', to: 'light', seconds: 0 },
        { type: 'fade', to: 'clear', seconds: 1.2 },
        {
            type: 'parallel',
            steps: [
                { type: 'mood', mood: 'day', seconds: 3 },
                { type: 'narrate', text: 'Skuggan är borta, och ljuset strömmar tillbaka över ringen.' }
            ]
        },
        { type: 'shrineOpen' },
        { type: 'voice', speaker: 'princess', text: 'Jag kände ljuset! Du är på väg – jag vet det!' },
        { type: 'walk', actor: 'hero', to: [{ x: 0, z: -5 }], speed: 3 },
        {
            type: 'parallel',
            steps: [
                { type: 'vanish', actor: 'hero', into: 'shrine', seconds: 1 },
                { type: 'fade', to: 'light', seconds: 1.3 }
            ]
        }
    ],
    ending: {
        title: 'Fortsättning följer…',
        copy: 'Ljuset har börjat återvända. Liora väntar bortom nästa ljusport.',
        button: 'Spela igen'
    }
};
