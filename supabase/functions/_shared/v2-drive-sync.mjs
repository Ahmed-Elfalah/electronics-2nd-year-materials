// Server only. Both the reader and service RPC are injected by the trusted host.
// No public handler, credential lookup, scheduling or automatic retries.
import {registryBaseline} from './v2-drive-baseline.mjs';
import {scanDriveTree} from './v2-drive-inventory.mjs';
import {snapshotProposals} from './v2-drive-proposals.mjs';

const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const ID = /^[A-Za-z0-9_-]{10,150}$/;
const valid = (ok, code) => { if (!ok) throw Error(code); };

function driveLink(raw) {
  valid(typeof raw === 'string' && /^https:\/\/drive\.google\.com\/[^\s#\\]+$/.test(raw), 'INVALID_DRIVE_URL');
  const [path] = raw.slice('https://drive.google.com'.length).split('?');
  const values = new URL(raw).searchParams.getAll('id');
  if (path === '/open' || path === '/uc') {
    valid(values.length === 1 && ID.test(values[0]), 'AMBIGUOUS_DRIVE_ID');
    return {kind:'file', id:values[0]};
  }
  const folder = /^\/drive\/folders\/([A-Za-z0-9_-]{10,150})\/?$/.exec(path);
  const file = /^\/file\/(?:u\/[0-9]+\/)?d\/([A-Za-z0-9_-]{10,150})(?:\/view)?\/?$/.exec(path);
  valid(!values.length && (folder || file), 'INVALID_DRIVE_URL');
  return {kind:folder ? 'folder' : 'file', id:(folder || file)[1]};
}

// Identity comes from the approved registry and exact in-term database URLs.
// Only a previous complete provider observation supplies physical names/parents.
export function syncBaseline(registry, context) {
  const {rootId,term,resources,previous} = context;
  const known = registryBaseline(registry,rootId);
  const flat = registry.flatIndex;
  valid(flat?.[registry.rootDrive.id]?.termKey === term && typeof term === 'string', 'TERM_MISMATCH');
  valid(Array.isArray(resources) && resources.length <= 10000 && Array.isArray(previous) &&
    previous.length <= 10000, 'INVALID_CONTEXT');
  const byKey = new Map(), ids = new Set(), merged = new Map();
  for (const r of resources) {
    valid(typeof r?.key === 'string' && /^[A-Za-z0-9_-]{1,310}$/.test(r.key) &&
      !byKey.has(r.key) && UUID.test(r.uuid) && !ids.has(r.uuid) &&
      ['drive','folder'].includes(r.kind), 'INVALID_RESOURCE');
    ids.add(r.uuid);
    byKey.set(r.key,{...r,link:driveLink(r.url)});
  }
  for (const entry of known) {
    for (const key of entry.resourceKeys) {
      valid(byKey.get(key)?.link.id === entry.id && flat[key]?.driveId === entry.id, 'REGISTRY_MISMATCH');
    }
  }
  for (const r of byKey.values()) {
    const catalog = Object.hasOwn(flat,r.key) ? flat[r.key] : null;
    const parent = byKey.get(r.parent);
    if (catalog) {
      valid(catalog.termKey === term && catalog.courseSlug === r.course &&
        catalog.parentKey === r.parent, 'CATALOG_RELATION_MISMATCH');
      // seedRows repeats a folder URL on text-only children.
      if (!catalog.driveId && !catalog.url && r.kind === 'drive' &&
          r.link.kind === 'folder' && r.url === parent?.url) continue;
      valid(catalog.driveId === r.link.id && driveLink(catalog.url).kind === r.link.kind, 'REGISTRY_MISMATCH');
    } else {
      valid(r.kind === 'drive' && r.link.kind === 'file' && parent?.link.kind === 'folder' &&
        parent.course === r.course && Object.hasOwn(flat,parent.key) &&
        flat[parent.key].driveId === parent.link.id, 'UNSCOPED_RESOURCE');
    }
    const {id,kind} = r.link;
    if (!merged.has(id)) merged.set(id,{id,kind,resourceKeys:[],bindings:[],name:null,parentId:null});
    const entry = merged.get(id);
    valid(entry.kind === kind, 'IDENTITY_COLLISION');
    entry.bindings.push({key:r.key,uuid:r.uuid,parentKey:r.parent});
  }
  const observations = new Map(previous.map(x => [x.id,x]));
  valid(observations.size === previous.length, 'DUPLICATE_OBSERVATION');
  for (const entry of merged.values()) {
    entry.bindings.sort((a,b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    entry.resourceKeys = entry.bindings.map(x => x.key);
    const old = observations.get(entry.id);
    if (old) {
      for (const field of ['name','parentId','size','md5','sha256']) entry[field] = old[field] ?? null;
    }
  }
  return [...merged.values()].sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

async function call(rpc, name, args) {
  const result = await rpc(name,args);
  if (result.error) throw result.error;
  return result.data;
}

export async function prepareDriveScan({rpc,reader,registry,scope,baselineRef,
  id=crypto.randomUUID(), capturedAt=new Date().toISOString()}) {
  valid(UUID.test(id) && /^[0-9a-f]{40}$/.test(baselineRef) && Number.isFinite(Date.parse(capturedAt))
    && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(scope || ''), 'INVALID_SCAN_REQUEST');
  const context = await call(rpc,'v2_drive_sync_context',{p_scope:scope});
  valid(context?.scope === scope && context.rootId === reader.approvedRoot &&
    /^[0-9a-f]{64}$/.test(context.fingerprint), 'SCOPE_MISMATCH');
  const baseline = syncBaseline(registry,context);
  const inventory = await scanDriveTree(reader,context.rootId);
  inventory.mappingFingerprint = context.fingerprint;
  const proposals = snapshotProposals(inventory,baseline);
  valid(proposals.length <= 30000, 'PROPOSAL_LIMIT');
  for (const [data,limit] of [[inventory,8000000],[baseline,4000000],[proposals,8000000]]) {
    valid(new TextEncoder().encode(JSON.stringify(data)).length <= limit, 'SCAN_SIZE_LIMIT');
  }
  // PostgreSQL additionally checks the actual jsonb text size. Never truncate.
  return {p_id:id,p_scope:scope,p_captured_at:capturedAt,p_baseline_ref:baselineRef,
    p_inventory:inventory,p_baseline:baseline,p_proposals:proposals,p_fingerprint:context.fingerprint};
}

// Retain the exact prepared object for explicit replay after an uncertain response.
export async function saveDriveScan(rpc, prepared) {
  const receipt = await call(rpc,'v2_commit_drive_scan',prepared);
  valid(receipt?.id === prepared.p_id && Number.isSafeInteger(receipt.generation) &&
    receipt.generation > 0 && receipt.complete === prepared.p_inventory.complete, 'UNCONFIRMED_SCAN');
  return receipt;
}

// Trusted caller may retain an exact private retry envelope before submitting.
// Never place this envelope in browser storage or logs.
export async function runDriveSync(options) {
  const prepared = await prepareDriveScan(options);
  if (options.retain) await options.retain(structuredClone(prepared));
  return saveDriveScan(options.rpc,prepared);
}
