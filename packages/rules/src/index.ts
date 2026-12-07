import type { Rule } from '@changji/types';
import { appearanceDrift, nameInconsistency } from './characters.js';
import { clothingContinuity, propContinuity } from './continuity.js';
import { durationAnomaly, missingLocation, missingReferences } from './episodes.js';
import { termInconsistency } from './glossary.js';
import { timelineConflict } from './timeline.js';
import { framingJump, orphanSpeaker, undefinedShotLocation, unregisteredPropMention, unusedCharacter } from './editorial.js';
import { bibleStub, missingAction } from './completeness.js';

export const builtinRules: readonly Rule[] = [
  appearanceDrift, nameInconsistency, timelineConflict, propContinuity,
  termInconsistency, durationAnomaly, missingReferences, clothingContinuity, missingLocation,
  orphanSpeaker, framingJump, unusedCharacter, undefinedShotLocation, unregisteredPropMention, missingAction, bibleStub,
];

export {
  appearanceDrift, nameInconsistency, timelineConflict, propContinuity,
  termInconsistency, durationAnomaly, missingReferences, clothingContinuity, missingLocation,
  orphanSpeaker, framingJump, unusedCharacter, undefinedShotLocation, unregisteredPropMention, missingAction, bibleStub,
};

export { appearanceValueIsKnown, appearanceValuesMatch } from './characters.js';
export { glossaryMatches, glossaryMessage, normalizeGlossary } from './glossary.js';
export { allowedSpeakers, characterLabelIndex, orphanSpeakerMessage, speakerLabel, uniqueCharacter } from './character-labels.js';
export { sceneGroups } from './scenes.js';
