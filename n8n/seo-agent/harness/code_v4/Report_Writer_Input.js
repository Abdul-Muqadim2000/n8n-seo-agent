// R3-P6 (item 6): one writer job per website whose data report has enough data this month: the figures (ids + what each one says, never a
// value: the writer writes [[F3]] and LA.fill puts the number in), the datasets' titles, sample sizes and methods, the business. A month
// that was skipped (too little data) writes nothing and costs nothing.
const plans = $('Assets Plan').all().map(i => i.json).filter(p => !p.nothing_to_do && p.report && !p.report.skip && p.report.writer);
const out = plans.map(p => ({ json: { ...p.report.writer, figures_text: p.report.writer.figures.map(f => '[[' + f.id + ']] = ' + f.says).join('\n'),
  datasets_text: p.report.writer.datasets.map(d => '- ' + d.title + ' (' + d.n + '): ' + d.method).join('\n') } }));
return out.length ? out : [{ json: { skip: true } }];
