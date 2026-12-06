const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,query,limit,getDoc,getDocs,writeBatch,serverTimestamp,updateDoc,setDoc,deleteDoc}=require('firebase/firestore');
const fs=require('fs');
async function main(){
 const root=fs.readFileSync('firestore.rules','utf8');
 const fragment=fs.readFileSync('work-in-progress/forum-rules-draft.txt','utf8');
 const marker='    // Deny access to all other documents';
 if(!root.includes(marker))throw Error('Could not locate existing default-deny rule');
 const rules=root.includes('function forumVerified()') ? root : root.replace(marker,fragment+'\n'+marker);
 const env=await initializeTestEnvironment({projectId:'demo-printprofit-forum',firestore:{rules}});
 try{
 const guest=env.unauthenticatedContext().firestore();
 const alice=env.authenticatedContext('alice',{email_verified:true}).firestore();
 const bob=env.authenticatedContext('bob',{email_verified:true}).firestore();
 const unverified=env.authenticatedContext('unverified',{email_verified:false}).firestore();
 function post(db,uid,id,values={}){let batch=writeBatch(db),topic=doc(db,'forumTopics',id);batch.set(topic,{title:'Print troubleshooting',category:'Help & troubleshooting',body:'My print has a problem',authorId:uid,authorName:'Maker',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),removed:false,...values});batch.set(doc(db,'forumPosting',uid),{lastAt:serverTimestamp(),target:'forumTopics/'+id});return batch.commit()}
 await assertFails(post(unverified,'unverified','bad'));
 await assertFails(post(alice,'bob','impersonation'));
 await assertSucceeds(post(alice,'alice','topic1'));
 await assertFails(post(alice,'alice','spam'));
 await assertSucceeds(getDoc(doc(guest,'forumTopics','topic1')));
 await assertSucceeds(getDocs(query(collection(guest,'forumTopics'),limit(30))));
 await assertFails(getDocs(collection(guest,'forumTopics')));
 await assertFails(getDoc(doc(guest,'forumPosting','alice')));
 await assertFails(updateDoc(doc(bob,'forumTopics','topic1'),{title:'[Removed topic]',body:'',removed:true,updatedAt:serverTimestamp()}));
 let reply=writeBatch(bob);reply.set(doc(bob,'forumTopics','topic1','replies','reply1'),{body:'Try a lower temperature',authorId:'bob',authorName:'Helper',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),removed:false});reply.set(doc(bob,'forumPosting','bob'),{lastAt:serverTimestamp(),target:'forumTopics/topic1/replies/reply1'});await assertSucceeds(reply.commit());
 await assertSucceeds(getDocs(query(collection(guest,'forumTopics','topic1','replies'),limit(30))));
 await assertFails(updateDoc(doc(alice,'forumTopics','topic1','replies','reply1'),{body:'',removed:true,updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(doc(bob,'forumTopics','topic1','replies','reply1'),{body:'',removed:true,updatedAt:serverTimestamp()}));
 await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();await setDoc(doc(db,'forumTopics','topic1','replies','host-test'),{body:'reply',authorId:'bob',removed:false});await setDoc(doc(db,'forumTopics','other-topic'),{authorId:'bob',removed:false});await setDoc(doc(db,'forumTopics','other-topic','replies','other-reply'),{body:'reply',authorId:'bob',removed:false})});
 await assertFails(deleteDoc(doc(bob,'forumTopics','topic1','replies','host-test')));
 await assertFails(deleteDoc(doc(unverified,'forumTopics','topic1','replies','host-test')));
 await assertFails(deleteDoc(doc(alice,'forumTopics','other-topic','replies','other-reply')));
 await assertFails(deleteDoc(doc(alice,'forumTopics','topic1')));
 await assertSucceeds(deleteDoc(doc(alice,'forumTopics','topic1','replies','host-test')));
 await assertFails(getDoc(doc(guest,'forumReports','report1')));
 await env.withSecurityRulesDisabled(async context=>{await setDoc(doc(context.firestore(),'forumPosting','bob'),{lastAt:new Date(0),target:'old'})});
 let report=writeBatch(bob);report.set(doc(bob,'forumReports','r2'),{topicId:'topic1',replyId:'reply1',reason:'Inappropriate content',reporterId:'bob',createdAt:serverTimestamp()});report.set(doc(bob,'forumPosting','bob'),{lastAt:serverTimestamp(),target:'forumReports/r2'});await assertSucceeds(report.commit());
 await assertFails(getDoc(doc(guest,'forumReports','r2')));
 await assertFails(deleteDoc(doc(bob,'forumReports','r2')));
 await assertFails(setDoc(doc(alice,'forumModerators','alice'),{enabled:true}));
 await env.withSecurityRulesDisabled(async context=>{await setDoc(doc(context.firestore(),'forumModerators','alice'),{enabled:true});await setDoc(doc(context.firestore(),'forumReports','r1'),{topicId:'topic1',replyId:'',reason:'A moderation report',reporterId:'bob',createdAt:new Date()})});
 await assertSucceeds(getDocs(query(collection(alice,'forumReports'),limit(30))));
 await assertFails(getDocs(query(collection(bob,'forumReports'),limit(30))));
 await assertSucceeds(deleteDoc(doc(alice,'forumReports','r1')));
 await assertSucceeds(updateDoc(doc(alice,'forumTopics','topic1'),{title:'[Removed topic]',body:'',removed:true,updatedAt:serverTimestamp()}));
 await assertFails(getDoc(doc(guest,'users','alice','projects','one')));
 await env.withSecurityRulesDisabled(async context=>{await setDoc(doc(context.firestore(),'forumTopics','delete-test'),{title:'Test',body:'Test discussion',removed:false,authorId:'bob'});await setDoc(doc(context.firestore(),'forumTopics','delete-test','replies','r1'),{body:'reply',authorId:'bob',removed:false})});
 await assertFails(deleteDoc(doc(bob,'forumTopics','delete-test')));
 await assertFails(deleteDoc(doc(unverified,'forumTopics','delete-test','replies','r1')));
 await assertSucceeds(deleteDoc(doc(alice,'forumTopics','delete-test','replies','r1')));
 await assertSucceeds(deleteDoc(doc(alice,'forumTopics','delete-test')));
 await assertFails(getDocs(query(collection(guest,'forumTopics','delete-test','replies'),limit(30))));
 console.log('PASS Firestore rules: guest reads, verification, ownership, cooldown, replies, private reports and moderator access');
 }finally{await env.cleanup()}
}
main().catch(err=>{console.error(err);process.exitCode=1});
