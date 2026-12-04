import { mutationGeneric as mutation,queryGeneric as query } from 'convex/server';
import { v } from 'convex/values';
import { requireSessionToken } from './profileStore.js';
import { swampSnapshot } from './swampRunValidator.js';
import { continuesCampaign,validateSnapshot } from '../src/swamp/runSnapshot.js';

async function owned(ctx,token){
  const {profile}=await requireSessionToken(ctx,token);
  const row=await ctx.db.query('swampRuns').withIndex('by_profile',q=>q.eq('profileId',profile._id)).unique();
  return {profileId:profile._id,row};
}

export const load=query({
  args:{token:v.string()},
  handler:async(ctx,{token})=>{
    const {row}=await owned(ctx,token);
    return row?{revision:row.revision,snapshot:row.snapshot}:null;
  },
});

export const save=mutation({
  args:{token:v.string(),revision:v.number(),snapshot:swampSnapshot,replace:v.boolean()},
  handler:async(ctx,{token,revision,snapshot,replace})=>{
    const {profileId,row}=await owned(ctx,token);
    validateSnapshot(snapshot);
    if(!Number.isSafeInteger(revision)||revision<0)throw new Error('Invalid save revision.');
    if((row?.revision??0)!==revision||row&&!replace&&!continuesCampaign(row.snapshot,snapshot))return {conflict:true};
    const next={revision:revision+1,snapshot};
    if(row)await ctx.db.patch(row._id,next);
    else await ctx.db.insert('swampRuns',{profileId,...next});
    return {revision:next.revision};
  },
});
