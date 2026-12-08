import type { StoryDefinition } from '../types';

import { intro } from './intro';
import { lightReturns } from './light-returns';
import { morvakWarning } from './morvak-warning';

/** Story films by id, kept apart from the playable scene registry. */
export const storyDefinitions: Record<string, StoryDefinition> = {
    intro,
    'morvak-warning': morvakWarning,
    'light-returns': lightReturns
};
