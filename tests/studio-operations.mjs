import assert from 'node:assert/strict';
import {
  StudioProjectHistory,batchSetBindings,compareProfiles,createStudioProject,duplicateProfile
} from '../js/studio-project.js';

const original=createStudioProject();
original.profiles[0].name='Arbeit';
original.profiles[0].bindings['0']={type:'keyboard.tap',key:4,holdMs:40};

const duplicated=duplicateProfile(original,0,1);
assert.equal(duplicated.profiles[1].name,'Arbeit (Kopie)');
assert.deepEqual(duplicated.profiles[1].bindings,original.profiles[0].bindings);
assert.notEqual(duplicated.profiles[1].id,original.profiles[0].id);
assert.equal(original.profiles[1].name,'Profil 2','source project remains immutable');

const action={type:'keyboard.chord',key:6,modifiers:[224],holdMs:50};
const batched=batchSetBindings(duplicated,1,[0,2,2,27],action);
assert.deepEqual(Object.keys(batched.profiles[1].bindings).sort((a,b)=>a-b),['0','2','27']);
assert.deepEqual(batched.profiles[1].bindings['27'],action);
assert.notEqual(batched.profiles[1].bindings['2'],action,'actions are copied');

const diff=compareProfiles(batched,0,1);
assert.deepEqual(diff.bindingSlots,[0,2,27]);
assert.equal(diff.nameChanged,true);
assert.equal(diff.rgbChanged,false);

const history=new StudioProjectHistory(original,2);
history.commit(duplicated);
history.commit(batched);
assert.equal(history.canUndo,true);
assert.equal(history.undo().profiles[1].bindings['27'],undefined);
assert.equal(history.undo().profiles[1].name,'Profil 2');
assert.equal(history.canUndo,false);
assert.equal(history.redo().profiles[1].name,'Arbeit (Kopie)');
history.commit(batchSetBindings(history.project,1,[5],action));
assert.equal(history.canRedo,false,'new edit clears redo history');

assert.throws(()=>duplicateProfile(original,0,0),/identisch|index/i);
assert.throws(()=>batchSetBindings(original,0,[28],action),/slot|index/i);
assert.throws(()=>batchSetBindings(original,0,[],action),/auswahl/i);
console.log('PASS: immutable profile duplicate/compare/batch operations and bounded undo/redo');
