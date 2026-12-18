import {prepareDriveScan} from './v2-drive-sync.mjs';

// One trusted worker invocation per configured scope. No browser-supplied root.
export async function processManualScan(options) {
  const {scope,rpc}=options;
  const claim=await rpc('v2_claim_drive_scan',{p_scope:scope});
  if (claim.error) throw claim.error;
  if (claim.data===null) return {state:'idle'};
  const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
  if (!uuid.test(claim.data?.id) || !uuid.test(claim.data?.token)) throw Error('INVALID_CLAIM');
  const {id,token}=claim.data;
  async function finish(payload) {
    const result=await rpc('v2_finish_drive_scan',{
      p_scope:scope,p_id:id,p_token:token,p_payload:payload
    });
    if (result.error) throw result.error;
    const expected=payload ? (payload.p_inventory.complete ? 'complete' : 'partial') : 'failed';
    if (result.data?.state!==expected || (payload && result.data.receipt?.id!==id))
      throw Error('UNCONFIRMED_FINISH');
    return result.data;
  }
  let prepared;
  try {
    prepared=await prepareDriveScan({...options,id});
  } catch {
    return finish(null);
  }
  try {
    return await finish(prepared);
  } catch (err) {
    // Only a definite SQL rejection can be marked failed. On lost ACK read
    // status, never post a compensating failure or replay an expired token.
    if (['PT409','22023','55000'].includes(err?.code)) return finish(null);
    throw err;
  }
}
