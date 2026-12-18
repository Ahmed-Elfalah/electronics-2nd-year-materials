// Prepare the existing snapshot RPC's p_proposals from trusted, scoped inputs.
// No I/O. Only observed parent links describe physical location.
import {reviewInventory} from './v2-drive-inventory.mjs';

export function snapshotProposals(snapshot, baseline) {
  const {rows, duplicateGroups} = reviewInventory(snapshot, baseline);
  const observed = new Map(snapshot.entries.map(x => [x.id, x]));
  const previous = new Map(baseline.map(x => [x.id, x]));
  function nearestFolder(parentId) {
    const visited = new Set();
    while (parentId) {
      if (visited.has(parentId) || visited.size > 50) throw Error('INVALID_PARENT_CHAIN');
      visited.add(parentId);
      const folder = observed.get(parentId);
      if (folder?.kind !== 'folder') return null;
      if (previous.get(parentId)?.resourceKeys.length) return parentId;
      parentId = folder.parentId;
    }
    return null;
  }

  // One decision per Drive ID and kind, even when both digests match.
  // A circular neighbour per digest keeps evidence linear for large groups.
  const matches = new Map();
  for (const {algorithm, ids} of duplicateGroups) {
    ids.forEach((id, i) => {
      const other = observed.get(ids[(i + 1) % ids.length]);
      if (!matches.has(id)) matches.set(id, []);
      matches.get(id).push({algorithm, count:ids.length, id:other.id, name:other.name,
        parentId:other.parentId, folderId:nearestFolder(other.parentId)});
    });
  }
  for (const [driveId, peers] of matches) rows.push({type:'duplicate_review', driveId, peers});
  return rows.map(row => {
    const item = observed.get(row.driveId);
    const old = previous.get(row.driveId);
    return {...row, name:item?.name ?? null, priorName:old?.name ?? null,
      parentId:item?.parentId ?? null, priorParentId:old?.parentId ?? null,
      folderId:nearestFolder(item?.parentId), resourceKeys:old?.resourceKeys.slice() ?? []};
  });
}
