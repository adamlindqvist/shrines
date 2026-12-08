import type { StoryDefinition } from '../types';

import { intro } from './intro';

/** Story films by id, kept apart from the playable scene registry. */
export const storyDefinitions: Record<string, StoryDefinition> = {
    intro
};
