'use strict';

(function exposeEffectiveTokens(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TokenMonitorEffectiveTokens = api;
})(typeof window !== 'undefined' ? window : null, function createEffectiveTokensApi() {
  // Converts cache read/write tokens into their input-token-equivalent weight
  // using each model's own real pricing (cache read is typically ~0.1x input,
  // cache write ~1.25x). Input and output tokens pass through unweighted.
  // Models with no known pricing (inputCostPerToken 0/absent) fall back to a
  // 1:1 ratio, so they render identically to the nominal total.
  function modelRatios(model, pricingByModel) {
    const pricing = pricingByModel?.[model];
    const inputCost = Number(pricing?.inputCostPerToken);
    if (!Number.isFinite(inputCost) || inputCost <= 0) return { read: 1, write: 1 };
    const readCost = Number(pricing?.cacheReadInputTokenCost);
    const writeCost = Number(pricing?.cacheCreationInputTokenCost);
    return {
      read: Number.isFinite(readCost) ? readCost / inputCost : 1,
      write: Number.isFinite(writeCost) ? writeCost / inputCost : 1
    };
  }

  function modelEffectiveTokens(model, period, pricingByModel) {
    const total = Number(period?.models?.[model] || 0);
    if (total <= 0) return 0;
    const output = Number(period?.modelOutputs?.[model] || 0);
    const cacheRead = Number(period?.modelCacheReads?.[model] || 0);
    const cacheWrite = Number(period?.modelCacheWrites?.[model] || 0);
    const input = Math.max(0, total - output - cacheRead - cacheWrite);
    const ratios = modelRatios(model, pricingByModel);
    return input + output + cacheRead * ratios.read + cacheWrite * ratios.write;
  }

  function periodEffectiveTotal(period, pricingByModel) {
    return Object.keys(period?.models || {})
      .reduce((sum, model) => sum + modelEffectiveTokens(model, period, pricingByModel), 0);
  }

  function clientEffectiveTokens(client, period, pricingByModel) {
    const models = period?.clientModels?.[client];
    if (!models || typeof models !== 'object') return Number(period?.clients?.[client] || 0);
    let sum = 0;
    for (const [model, nominalTokens] of Object.entries(models)) {
      const modelTotal = Number(period?.models?.[model] || 0);
      if (modelTotal <= 0) continue;
      const ratio = modelEffectiveTokens(model, period, pricingByModel) / modelTotal;
      sum += Number(nominalTokens || 0) * ratio;
    }
    return sum;
  }

  function modelIdsInPeriods(periods) {
    const ids = new Set();
    for (const period of Object.values(periods || {})) {
      for (const model of Object.keys(period?.models || {})) ids.add(model);
    }
    return [...ids];
  }

  return { modelEffectiveTokens, periodEffectiveTotal, clientEffectiveTokens, modelIdsInPeriods };
});
