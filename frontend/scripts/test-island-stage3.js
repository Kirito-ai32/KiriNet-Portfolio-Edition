const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./test-localization-support');
const {harness,expand,findDrag,findGesture}=require('./island-test-support');
const model=load('services/appearance.ts'),theme=load('constants/theme.ts');
const {miniPlayerLayout}=load('services/miniPlayerLayout.ts');
const geometry=load('services/islandGeometry.ts',{'./miniPlayerLayout':{miniPlayerLayout}});
const plain=v=>JSON.parse(JSON.stringify(v)),tick=()=>new Promise(r=>setTimeout(r,0));
const input=(patch={})=>({width:390,height:844,left:0,right:0,top:24,bottom:24,islandWidth:120,edgeClearance:24,inTabs:true,appearance:{...theme.mediaAppearance,miniHeight:44},...patch});
const point=tree=>{const node=tree.find(n=>n.props.testID==='kiri-island'),s=node.props.style.at(-1).transform;return{x:s[0].translateX,y:s[1].translateY};};
const drag=tree=>findDrag(tree.find(n=>n.type==='Detector').props.gesture);
function start(g){g.begin();g.start({absoluteX:100,absoluteY:100});}
function move(g,x,y,pointers=1){g.update({absoluteX:100+x,absoluteY:100+y,numberOfPointers:pointers});}
function end(g,success=true){g.end({},success);g.final();}

test('geometry clamps both edges/top/bottom, snaps nearest horizontal boundary and resolves ties stably',()=>{
 const b=geometry.islandBounds(input()),p=geometry.projectIsland({edge:'right',y:1},b);assert.equal(p.x,b.right);assert.equal(p.y,b.bottom);
 assert.deepEqual(plain(geometry.clampIsland({x:-1000,y:-1000},b)),{x:b.left,y:b.top});
 assert.deepEqual(plain(geometry.clampIsland({x:10000,y:10000},b)),{x:b.right,y:b.bottom});
 assert.equal(geometry.snapIsland({x:b.left,y:b.top},b,'right').edge,'left');assert.equal(geometry.snapIsland({x:b.right,y:b.bottom},b,'left').y,1);
 assert.equal(geometry.snapIsland({x:(b.left+b.right)/2,y:500},b,'right').edge,'right');
 assert(!geometry.islandBounds(input({width:70})).fits);assert(!geometry.islandBounds(input({height:100,composer:90})).fits);
 assert(!geometry.islandBounds(input({width:NaN})).fits);
});
test('IME/composer/cutout/navigation clearances reuse resize-safe layout without counting keyboard twice',()=>{
 const resized=geometry.islandBounds(input({height:440,keyboardTop:440,composer:60}));
 const overlay=geometry.islandBounds(input({height:740,keyboardTop:440,composer:60}));assert.equal(resized.bottom,overlay.bottom);
 const chat=geometry.islandBounds(input({inTabs:false,composer:92,left:25,right:18,top:40}));assert(chat.left>=25+24);assert.equal(chat.right,390-18-24-120);assert(chat.top>=40);
 assert(chat.bottom+44<=844-92);assert(geometry.islandBounds(input()).bottom+44<=844-24-theme.mediaAppearance.navigationClearance);
});
test('normalized anchor reprojects across portrait/landscape, expanded dimensions and tiny viewports',()=>{
 for(const b of [geometry.islandBounds(input()),geometry.islandBounds(input({width:844,height:390,islandWidth:248,appearance:{...theme.mediaAppearance,miniHeight:123}}))]){
  for(const edge of ['left','right']){const p=geometry.projectIsland({edge,y:.37},b);assert(p.x>=b.left&&p.x<=b.right);assert(p.y>=b.top&&p.y<=b.bottom);assert(Math.abs(geometry.snapIsland(p,b,edge).y-.37)<1e-9);}
 }
 const zero={left:12,right:12,top:20,bottom:20,fits:true};assert.equal(geometry.snapIsland({x:12,y:20},zero,'left').y,1);
});
test('actual drag starts without jump, follows/clamps finger; only successful release persists once, no media command',async()=>{
 for(const expanded of [false,true]){
  const h=harness(),tree=expanded?expand(h):h.render(),g=drag(tree),before=point(tree);assert.equal(g.holdMs,500);start(g);assert.deepEqual(point(tree),before);
  for(let i=0;i<50;i++)move(g,-i*4,-i*2);assert.equal(h.calls.save.length,0);
  move(g,-1000,-1000);assert.deepEqual(point(tree),{x:24,y:32});end(g);await tick();assert.equal(h.calls.save.length,1);
  assert.deepEqual(plain(h.appearance.appearance.accountIslandPositions.alice),{edge:'left',y:0});assert.equal(h.calls.step.length,0);assert.equal(h.calls.toggle,0);assert.equal(h.calls.stop,0);
 }
});
test('drag to right/bottom and hold-without-movement; no save on cancelled/invalid/multitouch gestures',async()=>{
 for(const scenario of ['cancel','nomove','multi','invalid','finalize']){
  const h=harness(),tree=h.render(),g=drag(tree),before=point(tree);start(g);
  if(scenario!=='nomove')move(g,-80,-80);
  if(scenario==='multi')move(g,-90,-90,2);
  if(scenario==='invalid')g.update({absoluteX:NaN,absoluteY:30,numberOfPointers:1});
  if(scenario==='finalize')g.final();else end(g,scenario!=='cancel');await tick();assert.equal(h.calls.save.length,0);assert.deepEqual(point(tree),before);assert.equal(h.calls.step.length,0);
 }
 const h=harness();h.setPosition('alice',{edge:'left',y:0});const tree=h.render(),g=drag(tree);start(g);move(g,10000,10000);end(g);await tick();assert.deepEqual(plain(h.appearance.appearance.accountIslandPositions.alice),{edge:'right',y:1});
});
test('actual native composition keeps Tap/Swipe/hold distinct and excludes SeekTrack/buttons',()=>{
 const h=harness(),tree=h.render(),gesture=tree.find(n=>n.type==='Detector').props.gesture;
 assert.equal(gesture.kind,'race');assert.equal(findGesture(gesture,'tap').duration,450);assert.equal(findDrag(gesture).holdMs,500);assert(findGesture(gesture,'pan'));
 const other=harness(),full=expand(other),walk=n=>Array.isArray(n)?n.flatMap(walk):n?.props?[n,...walk(n.props.children)]:[];
 const detector=full.find(n=>n.type==='Detector');assert(!walk(detector).some(n=>['Seek','Button'].includes(n.type)));
 const swipe=findGesture(detector.props.gesture,'pan'),g=findDrag(detector.props.gesture);swipe.begin();start(g);move(g,-80,-30);swipe.end({translationX:-80,translationY:0},false);end(g);assert.equal(other.calls.step.length,0);
});
test('source/URI/A-B-A, owner/session, every blocker, resize and unmount cancel drag without persistence',async()=>{
 for(const change of ['source','uri','return','account','revision','menu','modal','recording','seek','resize','unmount']){
  const h=harness(),tree=h.render(),g=drag(tree);start(g);move(g,-50,-100);
  if(change==='source'||change==='return'){h.sourceChange();if(change==='return')h.publish(h.item);}
  else if(change==='uri')h.publish({...h.item,uri:'/changed'});
  else if(change==='account')h.switchAccount();else if(change==='revision')h.revise();else if(change==='unmount')h.unmount();
  else if(change==='resize')h.render({viewport:{width:390,height:844}});
  else {const release=h.locks.acquire(change);release();h.render();}
  end(g);await tick();assert.equal(h.calls.save.length,0,change);assert.equal(h.calls.step.length,0,change);
 }
});
test('late callbacks from old recognizer cannot finish a new drag after a lock transition',async()=>{
 const h=harness(),old=drag(h.render());start(old);move(old,-30,-30);const release=h.locks.acquire('menu');h.render();release();const tree=h.render(),fresh=drag(tree);start(fresh);move(fresh,-100,-100);
 const before=point(tree);old.end({},true);old.final();assert.deepEqual(point(tree),before);end(fresh);await tick();assert.equal(h.calls.save.length,1);
});
test('keyboard correction/mode/viewport changes do not save, overwrite or leak account positions',()=>{
 const h=harness();h.setPosition('alice',{edge:'left',y:.8});h.setPosition('bob',{edge:'right',y:.2});
 const before=point(h.render()),keyboard=point(h.render({viewport:{width:320,height:440},keyboardTop:440,composer:60,inTabs:false}));assert(keyboard.y<before.y);
 assert.deepEqual(point(h.render()),before);expand(h);h.render({viewport:{width:740,height:390}});assert.equal(h.calls.save.length,0);assert.equal(h.appearance.appearance.accountIslandPositions.alice.y,.8);
 h.switchAccount();const bob=point(h.render());assert(bob.x>24);assert.notDeepEqual(bob,before);assert.equal(h.calls.save.length,0);
});
test('reduced motion skips timing; enabled motion snaps with existing duration; voice movable, circles unchanged',async()=>{
 for(const reduced of [true,false]){
  const h=harness();h.reduced(reduced);const tree=h.render();h.calls.animations.length=0;const g=drag(tree);start(g);move(g,-80,-100);end(g);await tick();
  assert.equal(h.calls.animations.length>0,!reduced);if(!reduced)assert(h.calls.animations.every(a=>a.duration===140));
 }
 const h=harness(),voice={...h.item,kind:'voice'};h.publish(voice);const tree=h.render({item:voice}),g=drag(tree);start(g);move(g,-90,-80);end(g);await tick();assert.equal(h.calls.save.length,1);assert.equal(h.calls.step.length,0);
 assert.equal(h.render({item:{...h.item,kind:'circle'}}).length,0);
});
test('failed storage rolls back to saved position and shows existing localized error, no fake persisted success',async()=>{
 const h=harness(),tree=h.render(),before=point(tree),g=drag(tree);h.failSave(true);start(g);move(g,-90,-80);end(g);await tick();assert.equal(h.calls.save.length,0);assert.deepEqual(point(tree),before);assert.equal(h.calls.notices[0].messageKey,'v2.saveFailed');
});
test('playback ticks and ACK metadata preserve the live drag anchor and recognizer',async()=>{
 const h=harness(),tree=h.render(),g=drag(tree);start(g);move(g,-60,-80);const before=point(tree);
 const ack={...h.item,messageId:'server-ack',duration:64};h.publish(ack);
 const next=h.render({item:ack,state:{playing:true,time:12,duration:64}});assert.equal(drag(next),g);assert.deepEqual(point(next),before);end(g);await tick();assert.equal(h.calls.save.length,1);
});
test('a previous async save completing during the next drag does not move its finger anchor',async()=>{
 const h=harness(),update=h.appearance.update;let release;const gate=new Promise(r=>release=r);
 h.appearance.update=async(...args)=>{await gate;return update(...args);};
 let tree=h.render(),g=drag(tree);start(g);move(g,-65,-70);end(g);
 start(g);move(g,-40,-60);const before=point(tree);release();await tick();tree=h.render();assert.deepEqual(point(tree),before);
 g=drag(tree);end(g);await tick();assert.equal(h.calls.save.length,2);assert.equal(h.calls.step.length,0);
});
function create(initializer){let state;const get=()=>state,set=patch=>{state={...state,...patch};};state=initializer(set,get);return Object.assign(select=>select(state),{getState:get});}
function persistence(){const disk=new Map();let actor={user:{id:'alice'},sessionRevision:1},gate;const storage={getItem:async key=>disk.get(key),setItem:async(key,value)=>{if(gate){const pending=gate;gate=undefined;pending.started();await pending.promise;}disk.set(key,value);}};
 const boot=()=>load('stores/appearanceStore.ts',{'../portfolio/storage':storage,zustand:{create},'../services/appearance':model}).useAppearanceStore;
 const preferences=store=>load('services/islandPositionPreferences.ts',{'../stores/appearanceStore':{useAppearanceStore:store},'../stores/userStore':{useUserStore:{getState:()=>actor}},'./appearance':model});
 return {disk,boot,preferences,holdNextWrite(){let started,release;const ready=new Promise(r=>started=r),promise=new Promise(r=>release=r);gate={started,promise};return{ready,release};},switchAccount(){actor={user:{id:'bob'},sessionRevision:2};}};
}
test('real serialized appearance persistence restores account-specific positions on restart without losing styles/wallpapers',async()=>{
 const h=persistence(),store=h.boot();await store.getState().hydrate();await store.getState().update(value=>({...value,accountPlayerStyles:{alice:model.defaultPlayerStyle},scopedWallpapers:{'alice:chat':{id:'violet',dim:.5,blur:2}}}));
 const service=h.preferences(store);await service.saveIslandPosition({edge:'left',y:.3},()=>true);h.switchAccount();await service.saveIslandPosition({edge:'right',y:.7},()=>true);
 const next=h.boot();await next.getState().hydrate();const a=next.getState().appearance;assert.equal(h.disk.size,1);assert.deepEqual(plain(model.islandPositionFor(a,'alice')),{edge:'left',y:.3});assert.equal(model.islandPositionFor(a,'bob').y,.7);assert.equal(model.islandPositionFor(a).y,1);assert.equal(model.islandPositionFor(a,'charlie').edge,'right');assert(a.accountPlayerStyles.alice);assert.equal(a.scopedWallpapers['alice:chat'].blur,2);
});
test('queued old-account position write is rejected at execution, not written into next account',async()=>{
 const h=persistence(),store=h.boot();await store.getState().hydrate();const gate=h.holdNextWrite();
 const blocker=store.getState().update(value=>({...value,glass:false}));await gate.ready;
 const pending=h.preferences(store).saveIslandPosition({edge:'left',y:.2},()=>true);const rejected=assert.rejects(pending,/Account changed/);
 h.switchAccount();gate.release();await blocker;await rejected;
 assert.equal(store.getState().appearance.accountIslandPositions,undefined);assert.equal(JSON.parse(h.disk.get(model.APPEARANCE_KEY)).accountIslandPositions,undefined);
});
test('malformed/prototype/foreign account positions default safely; older appearance version stays compatible',()=>{
 assert.deepEqual(plain(model.normalizeAppearance(model.defaultAppearance)),plain(model.defaultAppearance));
 const a=model.normalizeAppearance(JSON.parse('{"version":1,"accountIslandPositions":{"alice":{"edge":"left","y":4},"bob":{"edge":"fake","y":0.2},"__proto__":{"edge":"left","y":0},"../bad":{}}}'));
 assert.deepEqual(Object.keys(a.accountIslandPositions),['alice','bob']);assert.equal(a.accountIslandPositions.alice.y,1);assert.equal(a.accountIslandPositions.bob.edge,'right');assert.equal(model.normalizeIslandPosition({edge:'left',y:NaN}).edge,'right');assert.equal(model.islandPositionFor(a,'charlie').y,1);
});
