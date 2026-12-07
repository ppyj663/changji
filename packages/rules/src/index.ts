import type { Rule } from '@changji/types';
import { appearanceDrift, nameInconsistency } from './characters.js';
import { clothingContinuity, propContinuity } from './continuity.js';
import { durationAnomaly, missingLocation, missingReferences } from './episodes.js';
import { termInconsistency } from './glossary.js';
import { timelineConflict } from './timeline.js';

export const builtinRules: readonly Rule[] = [
  appearanceDrift, nameInconsistency, timelineConflict, propContinuity,
  termInconsistency, durationAnomaly, missingReferences, clothingContinuity, missingLocation,
];

export {
  appearanceDrift, nameInconsistency, timelineConflict, propContinuity,
  termInconsistency, durationAnomaly, missingReferences, clothingContinuity, missingLocation,
};
