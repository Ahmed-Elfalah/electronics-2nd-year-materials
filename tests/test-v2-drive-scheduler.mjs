import assert from 'node:assert/strict';
import {startDriveScheduler} from '../supabase/functions/_shared/v2-drive-scheduler.mjs';
const states=[];
let next, cancelled=false, calls=0;
const clock={
  setTimeout(fn,ms){assert.equal(ms,60000);next=fn;return 1;},
  clearTimeout(handle){assert.equal(handle,1);cancelled=true;}
};
const rpc=async(name,args)=>{
  assert.equal(name,'v2_tick_drive_schedule');
  assert.deepEqual(args,{p_scope:'fixture'});
  if(++calls===2) throw Error('transport');
  return {data:{state:'idle'}};
};
const stop=startDriveScheduler({scope:'fixture',rpc},s=>states.push(s),clock);
assert.equal(next,undefined);
await new Promise(resolve=>setImmediate(resolve));
await next(); await next();
assert.deepEqual(states,['idle','unconfirmed','idle']);
stop();
assert(cancelled);
console.log('Drive scheduler timer and uncertain transport passed');
