export function frameMonitor() {
  if (!new URLSearchParams(location.search).has('perf')) return () => {};
  const output = document.createElement('output');
  output.id='performance';
  output.style.cssText='position:fixed;bottom:2px;left:2px;z-index:99;background:#102821;color:white;font:11px monospace;padding:4px;pointer-events:none';
  document.body.append(output);
  let samples=[], previous=0, lastReport=0;
  return (now, started) => {
    if (previous && now-previous < 250) samples.push([now-previous,performance.now()-started]);
    previous=now;
    if (now-lastReport<2000 || !samples.length) return;
    const gaps=samples.map(s=>s[0]).sort((a,b)=>a-b);
    const work=samples.map(s=>s[1]).sort((a,b)=>a-b);
    const p95=a=>a[Math.floor((a.length-1)*.95)].toFixed(1);
    output.textContent='Frames '+samples.length+' | frame p95 '+p95(gaps)+' ms | CPU p95 '+p95(work)+' ms | >25ms '+gaps.filter(x=>x>25).length;
    samples=[];lastReport=now;
  };
}
