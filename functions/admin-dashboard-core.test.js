'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {requireOwnerMfa,summarizeSubscriptions,listTrialAccounts}=require('./admin-dashboard-core');
const now=1770000000;
const good={uid:'owner',token:{email:'OWNER@example.com',email_verified:true,auth_time:now-60,firebase:{sign_in_second_factor:'totp'}}};
test('owner gate requires verified email, recent real TOTP sign-in and configured identity',()=>{
 assert.equal(requireOwnerMfa(good,'owner@example.com',now),true);
 for(const change of [{email:'other@example.com'},{email_verified:false},{auth_time:now-12*3600},{auth_time:now+1},{firebase:{sign_in_second_factor:'phone'}}]){
  assert.equal(requireOwnerMfa({...good,token:{...good.token,...change}},'owner@example.com',now),false);
 }
 assert.equal(requireOwnerMfa(good,'',now),false);
});
test('subscription summary includes only matching live GBP Pro prices and recurring active revenue',()=>{
 const sub=(status,id,amount,interval,other={})=>({livemode:true,status,items:{data:[{quantity:2,price:{id,currency:'gbp',unit_amount:amount,recurring:{interval,interval_count:1}}}]},...other});
 const totals=summarizeSubscriptions([sub('active','month',250,'month'),sub('active','year',2400,'year',{cancel_at_period_end:true}),sub('trialing','month',250,'month'),sub('past_due','month',250,'month'),sub('active','unrelated',900,'month'),{...sub('active','month',250,'month'),livemode:false}],{monthly:'month',annual:'year'},true);
 assert.deepEqual(totals,{active:2,trialing:1,cancelling:1,pastDue:1,projectedMrrPence:900,coveredTrials:0});
});

test('trial account list includes only live matching Pro trials, with missing emails handled safely',()=>{
 const sub=(status,price,email,trialEnd,other={})=>({livemode:true,status,customer:{email},trial_end:trialEnd,items:{data:[{price:{id:price,currency:'gbp'}}]},...other});
 const items=[
  sub('trialing','month','later@example.com',now+700),
  sub('active','month','paid@example.com',now+100),
  sub('trialing','other','other@example.com',now+100),
  sub('trialing','month','test@example.com',now+100,{livemode:false}),
  sub('trialing','year','earlier@example.com',now+200),
  sub('trialing','month',null,null)
 ];
 assert.deepEqual(listTrialAccounts(items,{monthly:'month',annual:'year'},true),[
  {email:'earlier@example.com',trialEnd:now+200},
  {email:'later@example.com',trialEnd:now+700},
  {email:null,trialEnd:null}
 ]);
});

test('complimentary Pro replaces a trial in the dashboard only when Stripe is set to end by trial end',()=>{
 const trialEnd=now+7*86400;
 const sub={livemode:true,status:'trialing',customer:{email:'site@example.com',metadata:{printprofitUid:'site-uid'}},trial_end:trialEnd,cancel_at:trialEnd,items:{data:[{price:{id:'month',currency:'gbp'}}]}};
 const prices={monthly:'month',annual:'year'};
 const grants=new Map([['site-uid',{active:true,until:null}]]);
 assert.equal(summarizeSubscriptions([sub],prices,true,grants,now).trialing,0);
 assert.equal(summarizeSubscriptions([sub],prices,true,grants,now).coveredTrials,1);
 assert.deepEqual(listTrialAccounts([sub],prices,true,grants,now),[]);
 for(const other of [{...sub,cancel_at:null},{...sub,customer:{...sub.customer,metadata:{printprofitUid:'different'}}}]){
  assert.equal(summarizeSubscriptions([other],prices,true,grants,now).trialing,1);
  assert.equal(listTrialAccounts([other],prices,true,grants,now).length,1);
 }
 const shortGrant=new Map([['site-uid',{active:true,until:now+86400}]]);
 assert.equal(summarizeSubscriptions([sub],prices,true,shortGrant,now).trialing,1);
});

 test('daily traffic parses dates and metrics, sorts newest first, and handles missing data',()=>{
  const {parseDailyTraffic}=require('./admin-dashboard-core');
  const rows=[{dimensionValues:[{value:'20261203'}],metricValues:[{value:'5'},{value:'8'},{value:'12'}]},{dimensionValues:[{value:'20261204'}],metricValues:[{value:'7'},{value:'9'},{value:'15'}]},{dimensionValues:[{value:'bad'}]}];
  assert.deepEqual(parseDailyTraffic(rows),[{date:'2026-12-04',visitors:7,sessions:9,pageViews:15},{date:'2026-12-03',visitors:5,sessions:8,pageViews:12}]);
  assert.deepEqual(parseDailyTraffic(),[]);
 });
