/* ProofPoint — tiny dependency-free charts built from live arrays. */
window.PP = window.PP || {};
PP.charts = {};

(function () {
  var COLORS = ['#5c9476', '#3e8f86', '#d39a3a', '#9a7aa8', '#2f7d5b', '#b3453c', '#7d8c82'];

  PP.charts.colors = COLORS;

  PP.charts.donut = function (entries, label) {
    var total = entries.reduce(function (sum, entry) { return sum + entry.value; }, 0);
    var stops = [];
    var angle = 0;
    entries.forEach(function (entry) {
      if (!entry.value) return;
      var sweep = (entry.value / total) * 360;
      stops.push(entry.color + ' ' + angle + 'deg ' + (angle + sweep) + 'deg');
      angle += sweep;
    });
    if (!total) stops = ['var(--cream-200) 0deg 360deg'];

    var legend = entries.map(function (entry) {
      return '<div class="lg-row"><span class="sw" style="background:' + entry.color + '"></span>' +
        PP.esc(entry.label) + '<strong>' + entry.value + '</strong></div>';
    }).join('');

    return '<div class="donut-wrap">' +
      '<div style="width:132px;height:132px;border-radius:50%;flex:none;display:grid;place-items:center;background:conic-gradient(' + stops.join(',') + ')">' +
        '<div style="width:88px;height:88px;border-radius:50%;background:var(--white);display:grid;place-content:center;text-align:center">' +
          '<strong style="font-family:var(--font-display);font-size:24px;color:var(--forest-900);line-height:1.1">' + total + '</strong>' +
          '<span style="font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-400)">' + PP.esc(label || 'total') + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="legend">' + legend + '</div>' +
    '</div>';
  };

  PP.charts.bars = function (entries) {
    var max = entries.reduce(function (top, entry) { return Math.max(top, entry.value); }, 0) || 1;
    return '<div class="bars">' + entries.map(function (entry) {
      var width = Math.max(entry.value ? 4 : 0, Math.round((entry.value / max) * 100));
      return '<div class="bar-row"><div class="bar-top"><span>' + PP.esc(entry.label) + '</span><strong>' + entry.value + '</strong></div>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + width + '%' + (entry.color ? ';background:' + entry.color : '') + '"></div></div></div>';
    }).join('') + '</div>';
  };

  PP.charts.line = function (series) {
    var width = 600;
    var height = 150;
    var pad = 10;
    var max = series.reduce(function (top, point) { return Math.max(top, point.value); }, 0) || 1;
    var step = series.length > 1 ? (width - pad * 2) / (series.length - 1) : 0;

    var points = series.map(function (point, index) {
      var x = pad + index * step;
      var y = height - pad - (point.value / max) * (height - pad * 3);
      return [x, y];
    });

    var polyline = points.map(function (point) { return point[0].toFixed(1) + ',' + point[1].toFixed(1); }).join(' ');
    var area = 'M' + pad + ',' + (height - pad) + ' L' + points.map(function (point) { return point[0].toFixed(1) + ',' + point[1].toFixed(1); }).join(' L') +
      ' L' + (pad + (series.length - 1) * step).toFixed(1) + ',' + (height - pad) + ' Z';

    var grid = [0.25, 0.5, 0.75].map(function (fraction) {
      var y = height - pad - fraction * (height - pad * 2);
      return '<line x1="' + pad + '" x2="' + (width - pad) + '" y1="' + y + '" y2="' + y + '" stroke="var(--line-soft)" stroke-width="1"/>';
    }).join('');

    var dots = points.length <= 15 ? points.map(function (point) {
      return '<circle cx="' + point[0].toFixed(1) + '" cy="' + point[1].toFixed(1) + '" r="2.4" fill="var(--sage-600)"/>';
    }).join('') : '';

    return '<svg class="line-chart" viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" role="img" aria-label="Complaints submitted over time">' +
      grid +
      '<path d="' + area + '" fill="rgba(92,148,118,.12)"/>' +
      '<polyline points="' + polyline + '" fill="none" stroke="var(--sage-600)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots +
      '</svg>' +
      '<div class="row-between" style="font-size:9.5px;color:var(--ink-300);margin-top:4px">' +
        '<span>' + PP.esc(series[0] ? series[0].label : '') + '</span>' +
        '<span>' + PP.esc(series[series.length - 1] ? series[series.length - 1].label : '') + '</span>' +
      '</div>';
  };
})();
