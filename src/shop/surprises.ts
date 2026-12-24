// What goes wrong with the data from the second week on. Each surprise stays possible once it has shown up, so a query that handled everything last week has something new to learn.
import type { State } from './engine';
export interface Surprise { id: string; /** What to tell the player the morning it matters, after the machines ran. */ news: string; /** A nudge for someone who's stuck. */ help: string }
/** The surprises in today's data. */
export const surprisesOf = (_s: State): Surprise[] => [];
