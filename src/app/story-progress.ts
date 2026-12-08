/** Which story films the player has already watched. */
export type StoryProgress = { version: 1; seen: string[] };

export const STORY_KEY = 'shrines.story.v1';

type StoryStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Remembers watched stories, with an in-memory fallback if storage is unavailable. */
export class StoryStore {
    private readonly seenIds = new Set<string>();
    private readonly storage: () => StoryStorage;

    constructor(storage: () => StoryStorage = () => window.localStorage) {
        this.storage = storage;
        try {
            const saved: unknown = JSON.parse(this.storage().getItem(STORY_KEY) ?? 'null');
            const data = saved as Partial<StoryProgress> | null;
            if (data?.version === 1 && Array.isArray(data.seen))
                for (const id of data.seen) if (typeof id === 'string') this.seenIds.add(id);
        } catch {
            // A corrupt save or denied storage must never prevent play.
        }
    }

    hasSeen(id: string) {
        return this.seenIds.has(id);
    }

    markSeen(id: string) {
        if (this.seenIds.has(id)) return;
        this.seenIds.add(id);
        try {
            const data: StoryProgress = { version: 1, seen: [...this.seenIds] };
            this.storage().setItem(STORY_KEY, JSON.stringify(data));
        } catch {
            // The current session still remembers the story if saving is denied.
        }
    }
}
