import {processManualScan} from './v2-manual-drive-sync.mjs';

// The service host supplies a fixed scope and credentials. SQL owns the clock.
export async function tickDriveSchedule(options) {
  const result=await options.rpc('v2_tick_drive_schedule',{p_scope:options.scope});
  if(result.error) throw result.error;
  if(result.data?.state==='queued') return processManualScan(options);
  if(!['running','idle'].includes(result.data?.state)) throw Error('INVALID_TICK');
  return result.data;
}

// Explicit start only. Never overlap calls or retry an uncertain finish directly.
export function startDriveScheduler(options, report, clock=globalThis) {
  let stopped=false, timer;
  async function poll() {
    let state;
    try { state=(await tickDriveSchedule(options)).state; }
    catch { state='unconfirmed'; }
    if(stopped) return;
    timer=clock.setTimeout(poll,60000);
    report(state);
  }
  void poll();
  return ()=>{stopped=true;clock.clearTimeout(timer);};
}
