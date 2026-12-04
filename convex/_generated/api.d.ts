/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as arenaLobbies from "../arenaLobbies.js";
import type * as bossProgress from "../bossProgress.js";
import type * as characterItems from "../characterItems.js";
import type * as characterLoadouts from "../characterLoadouts.js";
import type * as crons from "../crons.js";
import type * as currency from "../currency.js";
import type * as directorInvestigation from "../directorInvestigation.js";
import type * as directorWorkstation from "../directorWorkstation.js";
import type * as doorDefinitions from "../doorDefinitions.js";
import type * as doors from "../doors.js";
import type * as emotes from "../emotes.js";
import type * as itChallenge from "../itChallenge.js";
import type * as itChallengeScoring from "../itChallengeScoring.js";
import type * as messages from "../messages.js";
import type * as npcCollectibleQuestStore from "../npcCollectibleQuestStore.js";
import type * as npcQuests from "../npcQuests.js";
import type * as office3Safe from "../office3Safe.js";
import type * as playerAppearance from "../playerAppearance.js";
import type * as playerSessions from "../playerSessions.js";
import type * as players from "../players.js";
import type * as profileCharacterState from "../profileCharacterState.js";
import type * as profileDataMigration from "../profileDataMigration.js";
import type * as profileStore from "../profileStore.js";
import type * as profiles from "../profiles.js";
import type * as puzzleQuiz from "../puzzleQuiz.js";
import type * as pvpMatches from "../pvpMatches.js";
import type * as pvpModeValidators from "../pvpModeValidators.js";
import type * as pvpSettingsValidators from "../pvpSettingsValidators.js";
import type * as questionReports from "../questionReports.js";
import type * as quizCleanupWorker from "../quizCleanupWorker.js";
import type * as quizGeneratedQuestions from "../quizGeneratedQuestions.js";
import type * as quizHistory from "../quizHistory.js";
import type * as quizLobbies from "../quizLobbies.js";
import type * as quizQuestions from "../quizQuestions.js";
import type * as quizSeatDefinitions from "../quizSeatDefinitions.js";
import type * as quizSelection from "../quizSelection.js";
import type * as quizStatistics from "../quizStatistics.js";
import type * as quizStatisticsModel from "../quizStatisticsModel.js";
import type * as quizStatisticsStore from "../quizStatisticsStore.js";
import type * as rewardStore from "../rewardStore.js";
import type * as rouletteRewards from "../rouletteRewards.js";
import type * as soloStudy from "../soloStudy.js";
import type * as swampRunValidator from "../swampRunValidator.js";
import type * as swampRuns from "../swampRuns.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  arenaLobbies: typeof arenaLobbies;
  bossProgress: typeof bossProgress;
  characterItems: typeof characterItems;
  characterLoadouts: typeof characterLoadouts;
  crons: typeof crons;
  currency: typeof currency;
  directorInvestigation: typeof directorInvestigation;
  directorWorkstation: typeof directorWorkstation;
  doorDefinitions: typeof doorDefinitions;
  doors: typeof doors;
  emotes: typeof emotes;
  itChallenge: typeof itChallenge;
  itChallengeScoring: typeof itChallengeScoring;
  messages: typeof messages;
  npcCollectibleQuestStore: typeof npcCollectibleQuestStore;
  npcQuests: typeof npcQuests;
  office3Safe: typeof office3Safe;
  playerAppearance: typeof playerAppearance;
  playerSessions: typeof playerSessions;
  players: typeof players;
  profileCharacterState: typeof profileCharacterState;
  profileDataMigration: typeof profileDataMigration;
  profileStore: typeof profileStore;
  profiles: typeof profiles;
  puzzleQuiz: typeof puzzleQuiz;
  pvpMatches: typeof pvpMatches;
  pvpModeValidators: typeof pvpModeValidators;
  pvpSettingsValidators: typeof pvpSettingsValidators;
  questionReports: typeof questionReports;
  quizCleanupWorker: typeof quizCleanupWorker;
  quizGeneratedQuestions: typeof quizGeneratedQuestions;
  quizHistory: typeof quizHistory;
  quizLobbies: typeof quizLobbies;
  quizQuestions: typeof quizQuestions;
  quizSeatDefinitions: typeof quizSeatDefinitions;
  quizSelection: typeof quizSelection;
  quizStatistics: typeof quizStatistics;
  quizStatisticsModel: typeof quizStatisticsModel;
  quizStatisticsStore: typeof quizStatisticsStore;
  rewardStore: typeof rewardStore;
  rouletteRewards: typeof rouletteRewards;
  soloStudy: typeof soloStudy;
  swampRunValidator: typeof swampRunValidator;
  swampRuns: typeof swampRuns;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
