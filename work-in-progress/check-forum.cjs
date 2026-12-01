const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(__dirname+'/forum-draft.js','utf8').replace(/^import .*;\s*$/gm,'');
const nodes=new Map();
function el(id=''){return {id,value:'',hidden:false,textContent:'',children:[],append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},reset(){},showModal(){this.open=true},close(){this.open=false}}}
const document={getElementById(id){if(!nodes.has(id))nodes.set(id,el(id));return nodes.get(id)},createElement:()=>el()};
const store=new Map(), writes=[], reads=[];let listener;
const ref=(...parts)=>({path:parts.map(p=>typeof p==='object'?p.path:p).join('/')});
const context={document,window:{PRINTPROFIT_FIREBASE_CONFIG:{}},URLSearchParams,location:{search:'',href:''},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},console,confirm:()=>true,prompt:()=>null,
 initializeApp:()=>({}),getApps:()=>[],getAuth:()=>({}),getFirestore:()=>({}),onAuthStateChanged:(a,cb)=>{listener=cb},signOut:async()=>{},
 collection:(db,...parts)=>ref(...parts),doc:(base,...parts)=>parts.length?ref(...parts):ref(base,'autoid'),query:(...args)=>args,orderBy:()=>{},limit:()=>{},startAfter:()=>{},
 getDocs:async q=>{reads.push(q);return {docs:[],size:0,empty:true}},getDoc:async()=>({exists:()=>false}),serverTimestamp:()=>({timestamp:true}),
 writeBatch:()=>({set:(r,d)=>writes.push({path:r.path,data:d}),commit:async()=>{}}),updateDoc:async()=>{},deleteDoc:async()=>{}};
vm.runInNewContext(source,context);
(async()=>{await listener(null);assert.match(document.getElementById('account').textContent,/guest/);document.getElementById('newTopic').onclick();assert.match(document.getElementById('status').textContent,/Sign in/);
await listener({uid:'user1',emailVerified:true});document.getElementById('nickname').value='Maker';document.getElementById('newTopic').onclick();assert(document.getElementById('composer').open);document.getElementById('title').value='My first question';document.getElementById('category').value='Tips & tricks';document.getElementById('body').value='How can I improve my print?';await document.getElementById('topicForm').onsubmit({preventDefault(){}});assert.equal(writes.length,2);assert.equal(writes[0].data.authorId,'user1');assert.equal(writes[0].data.authorName,'Maker');assert.equal(writes[1].data.target,writes[0].path);assert(context.location.href.includes('topic='));assert(reads.length);console.log('PASS guest gate, verified topic submission, nickname and atomic cooldown write');})().catch(e=>{console.error(e);process.exitCode=1});
