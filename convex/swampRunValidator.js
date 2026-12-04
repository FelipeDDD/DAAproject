import { v } from 'convex/values';

export const swampSnapshot=v.object({
  version:v.literal(1),hp:v.number(),
  choices:v.array(v.union(v.null(),v.object({category:v.string(),skill:v.string()}))),
  defeated:v.array(v.string()),collected:v.array(v.string()),firedTraps:v.array(v.string()),
  bossDrop:v.optional(v.object({x:v.number(),y:v.number()})),
  middleSlotsSwapped:v.optional(v.literal(true)),skillIndicators:v.optional(v.literal('hidden')),
  reachedRuinsPortal:v.optional(v.literal(true)),ambushVariant:v.optional(v.string()),
  ambushReadyAt:v.optional(v.array(v.array(v.union(v.string(),v.number())))),
});
