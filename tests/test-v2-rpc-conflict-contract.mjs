import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

// Application conflicts are permanent for a stale input; do not spoof PostgreSQL
// serialization failures. Native transaction errors are not intercepted or rewritten.
const root='supabase/patches';
const files=readdirSync(root).filter(name=>/^v2-.*candidate\.sql$/.test(name));
assert(files.length>=18,'candidate SQL inventory unexpectedly incomplete');
let conflicts=0;
for(const name of files){
 const sql=readFileSync(join(root,name),'utf8');
 assert(!/(?:errcode\s*=|raise\s+sqlstate)\s*'40001'/i.test(sql),name+' explicitly raises a retryable serialization failure');
 conflicts+=(sql.match(/errcode\s*=\s*'PT409'/gi)||[]).length;
}
assert(conflicts>=23,'expected deterministic conflicts missing');
console.log('V2 RPC conflict contract: '+files.length+' candidate patches; '+conflicts+' explicit PT409 guards; no deliberate 40001 raises.');
