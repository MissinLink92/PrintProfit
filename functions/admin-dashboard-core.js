'use strict';
const ownerAccess=require('./owner-access');

function requireOwnerMfa(auth, owner, nowSeconds = Math.floor(Date.now() / 1000)) {
  const configured = String(owner || '').trim().toLowerCase();
  const email = String(auth?.token?.email || '').trim().toLowerCase();
  const signedInAt = Number(auth?.token?.auth_time);
  return Boolean(configured && email === configured && auth?.token?.email_verified === true &&
    auth?.token?.firebase?.sign_in_second_factor === 'totp' &&
    Number.isFinite(signedInAt) && signedInAt <= nowSeconds && signedInAt > nowSeconds - 12 * 3600);
}

function trialCoveredByComplimentaryAccess(subscription, grants, nowSeconds) {
  if (subscription.status !== 'trialing') return false;
  const uid = subscription.customer?.metadata?.printprofitUid;
  const grant = typeof uid === 'string' ? grants.get(uid) : null;
  const trialEnd = Number(subscription.trial_end);
  const cancelAt = Number(subscription.cancel_at);
  return ownerAccess.grantActive(grant, nowSeconds) &&
    Number.isSafeInteger(trialEnd) && trialEnd > nowSeconds &&
    (grant.until === null || grant.until >= trialEnd) &&
    Number.isSafeInteger(cancelAt) && cancelAt > 0 && cancelAt <= trialEnd;
}

function summarizeSubscriptions(items, prices, livemode, grants = new Map(), nowSeconds = Math.floor(Date.now()/1000)) {
  const allowed = new Set([prices.monthly, prices.annual].filter(Boolean));
  const totals = {active:0, trialing:0, cancelling:0, pastDue:0, projectedMrrPence:0, coveredTrials:0};
  for (const subscription of items) {
    if (subscription.livemode !== livemode) continue;
    const proItems = (subscription.items?.data || []).filter(item => allowed.has(item.price?.id) && item.price?.currency === 'gbp');
    if (!proItems.length) continue;
    const status = subscription.status;
    if (trialCoveredByComplimentaryAccess(subscription, grants, nowSeconds)) { totals.coveredTrials++; continue; }
    if (status === 'active') totals.active++;
    else if (status === 'trialing') totals.trialing++;
    else if (status === 'past_due') totals.pastDue++;
    else continue;
    if (subscription.cancel_at_period_end || subscription.cancel_at) totals.cancelling++;
    if (status !== 'active') continue;
    for (const item of proItems) {
      const price = item.price;
      const amount = Number(price.unit_amount);
      const quantity = Number(item.quantity || 1);
      const interval = price.recurring?.interval;
      const intervalCount = Number(price.recurring?.interval_count || 1);
      if (!Number.isFinite(amount) || !Number.isFinite(quantity) || intervalCount < 1) continue;
      if (interval === 'month') totals.projectedMrrPence += amount * quantity / intervalCount;
      if (interval === 'year') totals.projectedMrrPence += amount * quantity / (12 * intervalCount);
    }
  }
  totals.projectedMrrPence = Math.round(totals.projectedMrrPence);
  return totals;
}
function listTrialAccounts(items, prices, livemode, grants = new Map(), nowSeconds = Math.floor(Date.now()/1000)) {
  const allowed = new Set([prices.monthly, prices.annual].filter(Boolean));
  return items.filter(subscription =>
    subscription.livemode === livemode &&
    subscription.status === 'trialing' &&
    !trialCoveredByComplimentaryAccess(subscription, grants, nowSeconds) &&
    (subscription.items?.data || []).some(item => allowed.has(item.price?.id) && item.price?.currency === 'gbp')
  ).map(subscription => ({
    email: typeof subscription.customer?.email === 'string' ? subscription.customer.email.trim() || null : null,
    trialEnd: Number.isFinite(subscription.trial_end) && subscription.trial_end > 0 ? subscription.trial_end : null
  })).sort((a, b) => (a.trialEnd ?? Infinity) - (b.trialEnd ?? Infinity) || (a.email || '').localeCompare(b.email || ''));
}

function parseDailyTraffic(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map(row => {
    const date = row.dimensionValues?.[0]?.value;
    if (!/^\d{8}$/.test(date || '')) return null;
    const values = row.metricValues || [];
    const count = n => { const v = Number(values[n]?.value); return Number.isFinite(v) && v >= 0 ? v : 0; };
    return {date: date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8), visitors:count(0), sessions:count(1), pageViews:count(2)};
  }).filter(Boolean).sort((a,b) => b.date.localeCompare(a.date));
}

module.exports = {requireOwnerMfa, summarizeSubscriptions, listTrialAccounts, parseDailyTraffic, ownerAccess};
