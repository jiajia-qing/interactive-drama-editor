import type { DramaProject } from './types';

export interface HistoryState {
  past: DramaProject[];
  present: DramaProject;
  future: DramaProject[];
}

export type HistoryAction =
  | { type: 'commit'; updater: (p: DramaProject) => DramaProject }
  | { type: 'live'; updater: (p: DramaProject) => DramaProject }
  | { type: 'checkpoint' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'replace'; project: DramaProject };

const LIMIT = 80;

export function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'commit': {
      const next = action.updater(state.present);
      if (next === state.present) return state;
      return {
        past: [...state.past, state.present].slice(-LIMIT),
        present: next,
        future: [],
      };
    }
    case 'live': {
      const next = action.updater(state.present);
      if (next === state.present) return state;
      return { ...state, present: next };
    }
    case 'checkpoint':
      return {
        past: [...state.past, state.present].slice(-LIMIT),
        present: state.present,
        future: [],
      };
    case 'undo': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, LIMIT),
      };
    }
    case 'redo': {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return {
        past: [...state.past, state.present].slice(-LIMIT),
        present: next,
        future: rest,
      };
    }
    case 'replace':
      return { past: [], present: action.project, future: [] };
    default:
      return state;
  }
}
