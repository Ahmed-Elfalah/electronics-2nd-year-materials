import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(process.cwd());
const Model = require(path.join(rootDir, 'js', 'v2-explorer-model.js'));

const catalogData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'catalog.json'), 'utf8'));
const termY2T1 = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'terms', 'year-2-t1.json'), 'utf8'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

test('builds published tree from real catalog.json and year-2-t1.json', () => {
  const tree = Model.buildCatalogTree(catalogData, { [termY2T1.key]: termY2T1 });
  assert.equal(tree.defaultTermKey, 'year-2-t1');
  assert.equal(tree.levels.length, 2);

  const y2 = tree.levels.find((l) => l.key === 'year-2');
  assert.ok(y2);
  assert.equal(y2.terms.length, 2);
  assert.equal(y2.terms[0].status, 'available');
  assert.equal(y2.terms[1].status, 'soon');
  assert.equal(y2.terms[0].subjects.length, 6);
});

test('skips replacedBy placeholder items in real EMF Exams folder', () => {
  const tree = Model.buildCatalogTree(catalogData, { [termY2T1.key]: termY2T1 });
  const loc = Model.findLocation(tree, 'year-2-t1', 'SUB_01_EMF', 'SUB_01_EMF_MAIN', ['SUB_01_EMF_EXAMS']);
  assert.equal(loc.folderChain.length, 1);
  assert.equal(loc.folderChain[0].name, 'Exams');
  // The two legacy items have display.replacedBy and must be excluded; chips become subfolders
  assert.equal(loc.folderChain[0].items.length, 0);
  assert.equal(loc.folderChain[0].subfolders.length, 2);
});

test('supports dynamic new level/term/multi-source subject without code edits', () => {
  const synthetic = {
    defaultTerm: 'year-4-t1',
    levels: [
      {
        key: 'year-4',
        name: 'الفرقة الرابعة',
        shortName: 'رابعة',
        heading: 'Electronics 4th Year Resources',
        order: 4,
        terms: [
          {
            key: 'year-4-t1',
            levelKey: 'year-4',
            number: 1,
            status: 'published',
            subjects: [
              {
                id: 'SUB_DSP',
                nameAr: 'معالجة الإشارات الرقمية',
                nameEn: 'DSP',
                sources: [
                  {
                    id: 'dr_a',
                    name: 'د. أحمد',
                    folders: [
                      {
                        id: 'f_exams',
                        name: 'Exams',
                        subfolders: [
                          {
                            id: 'f_mid',
                            name: 'Midterms',
                            items: [{ id: 'i_mid25', title: 'Midterm 2025.pdf' }]
                          }
                        ]
                      }
                    ]
                  },
                  {
                    id: 'dr_b',
                    name: 'د. منى',
                    folders: [{ id: 'f_lec', name: 'Lectures', items: [{ id: 'i_l1', title: 'Lec 1.pdf' }] }]
                  }
                ]
              },
              {
                id: 'SUB_DRAFT',
                nameAr: 'مادة مسودة',
                published: false,
                sources: []
              }
            ]
          }
        ]
      }
    ]
  };

  const tree = Model.buildCatalogTree(synthetic, {});
  const y4t1 = tree.levels[0].terms[0];
  assert.equal(y4t1.subjects.length, 1);
  assert.equal(y4t1.subjects[0].id, 'SUB_DSP');
  assert.equal(y4t1.subjects[0].sources.length, 2);

  // Without explicit sourceId, multi-source subject stops at source picker (source === null)
  const pickerLoc = Model.findLocation(tree, 'year-4-t1', 'SUB_DSP', null, []);
  assert.equal(pickerLoc.subject.id, 'SUB_DSP');
  assert.equal(pickerLoc.source, null);

  // With sourceId and nested folder chain, resolves down to Midterms
  const deepLoc = Model.findLocation(tree, 'year-4-t1', 'SUB_DSP', 'dr_a', ['f_exams', 'f_mid']);
  assert.equal(deepLoc.source.id, 'dr_a');
  assert.deepEqual(deepLoc.folderChain.map((f) => f.id), ['f_exams', 'f_mid']);
  assert.equal(deepLoc.folderChain[1].items[0].title, 'Midterm 2025.pdf');
});

test('filters out hidden, draft, and archived nodes at every depth', () => {
  const tree = Model.buildCatalogTree({
    levels: [
      { key: 'l_ok', name: 'OK', published: true, terms: [
        {
          key: 't_ok',
          number: 1,
          status: 'published',
          subjects: [{
            id: 's1',
            nameAr: 'مادة',
            sources: [{
              id: 'src1',
              name: 'مصدر',
              folders: [
                { id: 'f_pub', name: 'Public', items: [
                  { id: 'i_pub', title: 'Visible.pdf', published: true },
                  { id: 'i_hid', title: 'Hidden.pdf', hidden: true },
                  { id: 'i_arc', title: 'Archived.pdf', archived: true },
                  { id: 'i_drf', title: 'Draft.pdf', published: false }
                ]},
                { id: 'f_hid', name: 'Secret', hidden: true, items: [{ id: 'i_sec', title: 'No.pdf' }] }
              ]
            }]
          }]
        },
        { key: 't_draft', number: 2, status: 'draft', subjects: [{ id: 's_no', nameAr: 'Draft' }] }
      ]},
      { key: 'l_arch', name: 'Archived Level', archived: true, terms: [] }
    ]
  }, {});

  assert.equal(tree.levels.length, 1);
  assert.equal(tree.levels[0].terms[0].status, 'available');
  assert.equal(tree.levels[0].terms[1].status, 'soon'); // replaced placeholder
  const folders = tree.levels[0].terms[0].subjects[0].sources[0].folders;
  assert.equal(folders.length, 1);
  assert.equal(folders[0].items.length, 1);
  assert.equal(folders[0].items[0].id, 'i_pub');

  // Search must not leak hidden/draft/archived titles
  const subjects = tree.levels[0].terms[0].subjects;
  assert.equal(Model.filterSubjects(subjects, 'Hidden').length, 0);
  assert.equal(Model.filterSubjects(subjects, 'Archived').length, 0);
  assert.equal(Model.filterSubjects(subjects, 'Secret').length, 0);
});

test('Arabic normalization search matches alef, taa marbuta, diacritics and English', () => {
  const tree = Model.buildCatalogTree(catalogData, { [termY2T1.key]: termY2T1 });
  const subjects = tree.levels[0].terms[0].subjects;

  assert.equal(Model.normalizeArabic('إِلكتْرونِيّات'), 'الكترونيات');
  assert.equal(Model.normalizeArabic('البرمجة كائنية التوجه'), 'البرمجه كائنيه التوجه');

  const emfMatch = Model.filterSubjects(subjects, 'المجالات');
  assert.equal(emfMatch.length, 1);
  assert.equal(emfMatch[0].id, 'SUB_01_EMF');

  const javaMatch = Model.filterSubjects(subjects, 'oop java');
  assert.equal(javaMatch.length, 1);
  assert.equal(javaMatch[0].id, 'SUB_03_OOP_JAVA');

  const docMatch = Model.filterSubjects(subjects, 'اسماعيل');
  assert.equal(docMatch.length, 1);
  assert.equal(docMatch[0].id, 'SUB_06_HUMANITIES');
});

test('deep link hash round-trip preserves term, subject, source and nested folders', () => {
  const state = {
    termKey: 'year-2-t1',
    subjectId: 'SUB_01_EMF',
    sourceId: 'SUB_01_EMF_MAIN',
    folderIds: ['SUB_01_EMF_EXAMS', 'SUB_01_EMF_MIDTERMS_FOLDER']
  };
  const hash = Model.buildDeepLinkHash(state);
  const parsed = Model.parseDeepLinkHash(hash);
  assert.deepEqual(parsed, state);
});

test('telemetry builder minimizes search events (no raw search text)', () => {
  const event = Model.createTelemetryEvent('explorer_search', {
    levelKey: 'year-2',
    termKey: 'year-2-t1',
    query: 'كلمة بحث سرية',
    queryLength: 13,
    resultCount: 2
  });
  assert.equal(event.event_type, 'explorer_search');
  assert.equal(event.query_length, 13);
  assert.equal(event.result_count, 2);
  assert.equal('query' in event, false);
});

test('safeExternalUrl rejects javascript: and non-http schemes', () => {
  assert.equal(Model.safeExternalUrl('javascript:alert(1)'), null);
  assert.equal(Model.safeExternalUrl('data:text/html,hi'), null);
  assert.equal(Model.safeExternalUrl('https://drive.google.com/drive/folders/abc123'), 'https://drive.google.com/drive/folders/abc123');
});

test('UI source avoids innerHTML and never renders admin links', () => {
  const uiCode = fs.readFileSync(path.join(rootDir, 'js', 'v2-explorer-ui.js'), 'utf8');
  assert.equal(uiCode.includes('innerHTML'), false);
  assert.equal(uiCode.includes('لوحة تحكم المشرف'), false);
  assert.equal(uiCode.includes('is_admin'), false);
});

console.log(`\nALL V2-05 EXPLORER TESTS PASSED: ${passed}/${passed}`);
