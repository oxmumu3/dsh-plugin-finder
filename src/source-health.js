// History comparisons and the visible decision must agree on whether a
// search without matches established a result or still needs another look.
const records = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];

export function needsSearchRetry(plan, discovery, health = experienceSourceHealth(discovery)) {
  return plan?.kind === 'gap' && (Boolean(health?.incomplete) ||
    ![...records(discovery?.sources), ...records(discovery?.sourceCoverage)]
      .some(source => ['live', 'cached'].includes(source.status)));
}

export function experienceSourceHealth(discovery) {
  if (!discovery) return null;
  const sources = [...records(discovery.sources), ...records(discovery.sourceCoverage)];
  const coverage = records([discovery.coverage, ...records(discovery.sourceCoverage)]);
  const positiveCount = value => Number.isFinite(value) && value > 0;
  // Reasons live on the search coverage only; sourceCoverage repeats per-source
  // counts and must not double a single candidate.
  const excluded = {};
  for (const item of records([discovery.coverage])) for (const [reason, count] of Object.entries(item.excludedReasons ?? {})) if (Number.isFinite(count) && count > 0) excluded[reason] = (excluded[reason] ?? 0) + count;
  const returned = Number.isFinite(discovery.coverage?.returned) ? discovery.coverage.returned : null;
  const noneBack = returned === 0;
  const sourceTrouble = ['failed', 'partial', 'incomplete'].includes(discovery.status) || sources.some(source => ['failed', 'stale', 'partial'].includes(source.status));
  const foundTail = '已经找到的照常能用，但不代表没有更合适的。';
  const noneTail = '这次一个都没找到，但不代表没有合适的插件。';
  const unknownTail = '当前判断仅基于已返回资料，不能据此确认没有合适的插件。';
  const tail = noneBack ? noneTail : returned > 0 ? foundTail : unknownTail;
  const extra = sourceTrouble ? '另外，还有目录来源这次没读到，具体原因见来源明细。' : '';
  // A 403 is not GitHub throttling unless read() confirmed the rate-limit signal;
  // generic denials keep their own source-not-readable wording.
  if (excluded['author-rate-limited']) return { incomplete: true, message: `GitHub 这次限制了 ${excluded['author-rate-limited']} 个候选的作者资料核对（请求过快），这些没算进结果；${extra}${tail}` };
  if (excluded['author-source-limited']) return { incomplete: true, message: `有 ${excluded['author-source-limited']} 个候选的来源这次返回限流（HTTP 429），这些没算进结果；${extra}${tail}` };
  if (excluded['author-unauthorized']) return { incomplete: true, message: `有 ${excluded['author-unauthorized']} 个候选的来源这次需要授权（HTTP 401），这些没算进结果；${extra}${tail}` };
  if (excluded['author-forbidden']) return { incomplete: true, message: `有 ${excluded['author-forbidden']} 个候选的来源这次拒绝访问（HTTP 403），这些没算进结果；${extra}${tail}` };
  if (excluded['author-missing']) return { incomplete: Boolean(sourceTrouble || !(Number.isFinite(returned) && returned >= 6)), message: `有 ${excluded['author-missing']} 个候选的作者资料这次打不开（HTTP 404），这些没算进结果；${extra}${tail}` };
  if (excluded['author-incompatible']) return { incomplete: false, message: `另有 ${excluded['author-incompatible']} 个候选已判为和当前宿主不兼容，没有列进结果；它们当前不能装。${noneBack ? '这次一个都没找到，但不代表没有合适的插件。' : ''}` };
  if (sourceTrouble) return { incomplete: true, message: `部分来源尚未查完。${noneBack ? noneTail : returned > 0 ? foundTail : unknownTail}` };
  // A live index does not mean every match was read or its requirements verified.
  // Known exclusions (such as a required Key or reaching the 6-candidate top-K cap
  // with zero uncertain exclusions) are not unfinished evidence.
  const uncertainExclusion = coverage.some(item => ['author-read-timeout', 'author-unresolved', 'extra-key-unknown'].some(reason => positiveCount(item.excludedReasons?.[reason])));
  const candidateCapReached = Number.isFinite(returned) && returned >= 6;
  if (uncertainExclusion || (!candidateCapReached && coverage.some(item => positiveCount(item.uninspected)))) {
    return { incomplete: true, message: `部分候选尚未核对完整。${noneBack ? noneTail : returned > 0 ? foundTail : unknownTail}` };
  }
  if (sources.some(source => source.status === 'cached')) return { incomplete: false, message: '部分来源使用缓存。可以展开搜索依据，核对资料的读取时间。' };
  return null;
}
