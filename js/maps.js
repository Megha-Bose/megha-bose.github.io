// Concept maps: how the ideas in a field connect, why each one exists, and when to use it.
//
// <div class="sf" data-sf="map" data-src="/data/<post>/<name>.json"></div>
//
// {
//   "title": "...", "sub": "...", "w": 900, "h": 520,
//   "groups": [{ "id", "label", "tok" }],                  tok: a b c good bad warn muted
//   "nodes": [{ "id", "label" ("\n" breaks a line), "x", "y", "g",
//               "why": "the problem that forced this idea to exist",
//               "use": "reach for it when ...", "avoid": "not when ...",
//               "posts": [[slug, title], ...], "ideas": [[anchor, name], ...] }],
//   "edges": [{ "u", "v", "t": "builds" | "fixes" | "alt" | "same", "note" }],
//              builds: v builds on u.  fixes: v fixes a weakness of u.  alt: a different answer to the same question.
//              same: the same underlying idea in a different place.
//   "tours": [{ "name", "steps": [{ "caption": "html", "on": [ids], "focus": id }] }],
//   "quietEdges": true                                     fade edges until something is selected
//   "bands": [{ "y", "h", "label", "tok" }]                 optional background plates (layers)
//   "ideasUrl": "/posts/core-ideas/"
// }
(function () {
  'use strict';
  var D = window.AlgoDemos;
  var h = D.h, svg = D.svg;
  var TOK = { a: 'var(--sf-a)', b: 'var(--sf-b)', c: 'var(--sf-c)', good: 'var(--sf-good)', bad: 'var(--sf-bad)', warn: 'var(--sf-warn)', muted: 'var(--sf-muted)' };
  var EDGE = {
    builds: { name: 'builds on', color: 'var(--sf-muted)', dash: '', arrow: true },
    fixes: { name: 'fixes a weakness of', color: 'var(--sf-a)', dash: '', arrow: true },
    alt: { name: 'alternative to', color: 'var(--sf-b)', dash: '6 4', arrow: false },
    same: { name: 'same idea as', color: 'var(--sf-c)', dash: '2 4', arrow: false }
  };
  var uid = 0;

  function relation(e, me) {
    var t = e.t;
    if (t === 'builds') return e.v === me ? 'Builds on' : 'Leads to';
    if (t === 'fixes') return e.v === me ? 'Fixes a weakness of' : 'Weakness fixed by';
    if (t === 'alt') return 'Alternative to';
    return 'Same idea as';
  }

  function build(root, spec) {
    var ui = D.frame(root, spec.title, spec.sub);
    var W = spec.w || 900, H = spec.h || 520;
    var byId = {};
    spec.nodes.forEach(function (n) { byId[n.id] = n; });
    var groups = {};
    (spec.groups || []).forEach(function (g) { groups[g.id] = g; });
    var tours = spec.tours || [];
    var st = { tour: -1, step: 0, focus: null };

    // mode buttons: free exploration, then one button per guided question
    var modeBtns = [];
    if (tours.length) {
      var field = h('div', { class: 'sf-field sf-map-modes' }, [h('label', { text: 'Question' })]);
      [{ name: 'Explore freely' }].concat(tours).forEach(function (t, i) {
        var b = h('button', { class: 'sf-btn', type: 'button', text: t.name, onclick: function () { st.tour = i - 1; st.step = 0; st.focus = null; render(); } });
        modeBtns.push(b);
        field.appendChild(b);
      });
      ui.body.appendChild(field);
    }

    var id = 'sfm' + (uid++);
    var plot = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'sf-map', role: 'img', 'aria-label': spec.title });
    var defs = svg('defs');
    Object.keys(EDGE).forEach(function (k) {
      if (!EDGE[k].arrow) return;
      defs.appendChild(svg('marker', { id: id + k, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
        [svg('path', { d: 'M0 0L10 5L0 10z', style: 'fill:' + EDGE[k].color })]));
    });
    plot.appendChild(defs);
    // optional background plates, one per layer
    (spec.bands || []).forEach(function (b) {
      var c = TOK[b.tok] || b.tok;
      plot.appendChild(svg('rect', { x: 2, y: b.y, width: W - 4, height: b.h, rx: 10, class: 'sf-map-band', style: 'fill:' + c + ';stroke:' + c }));
      plot.appendChild(svg('text', { x: 12, y: b.y + 16, class: 'sf-map-bandlabel', style: 'fill:' + c, text: b.label }));
    });
    var edgeLayer = svg('g'), nodeLayer = svg('g');
    plot.appendChild(edgeLayer);
    plot.appendChild(nodeLayer);

    // nodes: rounded boxes sized to their label
    var boxes = {};
    spec.nodes.forEach(function (n) {
      var lines = String(n.label).split('\n');
      var w = Math.max.apply(null, lines.map(function (l) { return l.length; })) * 7.7 + 22;
      var hgt = lines.length * 16 + 12;
      var g = svg('g', { class: 'sf-map-node', tabindex: 0, role: 'button', 'aria-label': lines.join(' ') });
      var col = TOK[(groups[n.g] || {}).tok] || TOK.muted;
      var rect = svg('rect', { x: n.x - w / 2, y: n.y - hgt / 2, width: w, height: hgt, rx: 8, style: 'stroke:' + col });
      g.appendChild(rect);
      lines.forEach(function (l, i) {
        g.appendChild(svg('text', { x: n.x, y: n.y - (lines.length - 1) * 8 + i * 16 + 4.5, 'text-anchor': 'middle', text: l }));
      });
      g.addEventListener('click', function () { st.focus = n.id; render(); });
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); st.focus = n.id; render(); } });
      nodeLayer.appendChild(g);
      boxes[n.id] = { g: g, rect: rect, w: w, h: hgt, col: col };
    });

    // edges are clipped to the edge of each box so arrowheads stay visible
    function clip(n, b, dx, dy) {
      var sx = dx ? (b.w / 2 + 3) / Math.abs(dx) : Infinity, sy = dy ? (b.h / 2 + 3) / Math.abs(dy) : Infinity;
      var s = Math.min(sx, sy);
      return [n.x + dx * s, n.y + dy * s];
    }
    var edgeEls = [];
    spec.edges.forEach(function (e) {
      var a = byId[e.u], b = byId[e.v], k = EDGE[e.t] || EDGE.builds;
      if (!a || !b) return;
      var dx = b.x - a.x, dy = b.y - a.y;
      var p = clip(a, boxes[e.u], dx, dy), q = clip(b, boxes[e.v], -dx, -dy);
      var line = svg('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], class: 'sf-map-edge',
        style: 'stroke:' + k.color + (k.dash ? ';stroke-dasharray:' + k.dash : '') });
      if (k.arrow) line.setAttribute('marker-end', 'url(#' + id + e.t + ')');
      edgeLayer.appendChild(line);
      edgeEls.push({ e: e, el: line });
    });

    var wrap = h('div', { class: 'sf-map-wrap' }, [plot]);
    ui.body.appendChild(wrap);

    // On narrow screens the diagram is replaced (via CSS) by the same concepts as grouped, tappable chips.
    var chips = {};
    var listView = h('div', { class: 'sf-map-list' });
    (spec.groups || []).forEach(function (g) {
      var row = h('div', { class: 'sf-map-list-group' }, [h('p', { class: 'sf-rowlabel', style: 'color:' + (TOK[g.tok] || g.tok), text: g.label })]);
      var box = h('div', { class: 'sf-chips' });
      spec.nodes.forEach(function (n) {
        if (n.g !== g.id) return;
        var c = h('button', { class: 'sf-chip sf-chip-btn sf-map-chip', type: 'button', style: '--tok:' + boxes[n.id].col, text: String(n.label).replace(/\n/g, ' '),
          onclick: function () { st.focus = n.id; render(); card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
        chips[n.id] = c;
        box.appendChild(c);
      });
      row.appendChild(box);
      listView.appendChild(row);
    });
    ui.body.appendChild(listView);

    var card = h('div', { class: 'sf-map-card' });
    ui.body.appendChild(card);

    var legendItems = (spec.groups || []).map(function (g) { return [TOK[g.tok] || g.tok, g.label]; });
    var used = {};
    spec.edges.forEach(function (e) { used[e.t] = 1; });
    Object.keys(EDGE).forEach(function (k) { if (used[k]) legendItems.push([EDGE[k].color, EDGE[k].name.replace(' of', '')]); });
    ui.body.appendChild(D.legend(legendItems));

    var prev = h('button', { class: 'sf-btn', type: 'button', text: 'Back', onclick: function () { if (st.step > 0) { st.step--; st.focus = null; render(); } } });
    var next = h('button', { class: 'sf-btn sf-btn-primary', type: 'button', text: 'Next', onclick: function () { var t = tours[st.tour]; if (t && st.step < t.steps.length - 1) { st.step++; st.focus = null; render(); } } });
    var clear = h('button', { class: 'sf-btn', type: 'button', text: 'Clear selection', onclick: function () { st.focus = null; render(); } });
    ui.controls.appendChild(prev);
    ui.controls.appendChild(next);
    ui.controls.appendChild(clear);

    function neighbours(nid) {
      var out = {};
      out[nid] = 1;
      spec.edges.forEach(function (e) { if (e.u === nid) out[e.v] = 1; if (e.v === nid) out[e.u] = 1; });
      return out;
    }

    function showCard(n) {
      card.textContent = '';
      if (!n) {
        card.appendChild(h('p', { class: 'sf-map-hint', text: st.tour >= 0 ? 'Tap any concept on the map for details.' : 'Tap a concept to see why it exists, when to use it, and what it connects to.' }));
        return;
      }
      var g = groups[n.g];
      card.appendChild(h('p', { class: 'sf-map-name' }, [h('span', { class: 'sf-swatch', style: 'background:' + boxes[n.id].col }), String(n.label).replace(/\n/g, ' '), g ? h('span', { class: 'sf-map-group', text: g.label }) : null]));
      [['Why it exists', n.why], ['Use it when', n.use], ['Not when', n.avoid]].forEach(function (row) {
        if (row[1]) card.appendChild(h('p', { class: 'sf-map-row' }, [h('b', { text: row[0] + ': ' }), h('span', { html: row[1] })]));
      });
      var rel = spec.edges.filter(function (e) { return e.u === n.id || e.v === n.id; });
      if (rel.length) {
        var list = h('ul', { class: 'sf-map-rel' });
        rel.forEach(function (e) {
          var other = byId[e.u === n.id ? e.v : e.u];
          var btn = h('button', { class: 'sf-chip sf-chip-btn', type: 'button', text: String(other.label).replace(/\n/g, ' '), onclick: function () { st.focus = other.id; render(); } });
          list.appendChild(h('li', null, [h('span', { class: 'sf-map-reltype', style: 'color:' + EDGE[e.t].color, text: relation(e, n.id) }), ' ', btn, e.note ? h('span', { class: 'sf-map-note', html: ' ' + e.note }) : null]));
        });
        card.appendChild(list);
      }
      if (n.ideas && n.ideas.length) {
        var chips = h('p', { class: 'sf-map-row' }, [h('b', { text: 'Core ideas: ' })]);
        n.ideas.forEach(function (it, i) {
          if (i) chips.appendChild(document.createTextNode(', '));
          chips.appendChild(h('a', { href: (spec.ideasUrl || '/posts/core-ideas/') + '#' + it[0], text: it[1] }));
        });
        card.appendChild(chips);
      }
      if (n.posts && n.posts.length) {
        var reads = h('p', { class: 'sf-map-row' }, [h('b', { text: 'Read: ' })]);
        n.posts.forEach(function (p, i) {
          if (i) reads.appendChild(document.createTextNode(' · '));
          reads.appendChild(h('a', { href: '/posts/' + p[0] + '/', text: p[1] }));
        });
        card.appendChild(reads);
      }
    }

    function render() {
      modeBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', i - 1 === st.tour ? 'true' : 'false'); });
      var tour = tours[st.tour];
      var step = tour ? tour.steps[st.step] : null;
      var lit = null;
      if (st.focus) lit = neighbours(st.focus);
      else if (step) { lit = {}; (step.on || []).forEach(function (x) { lit[x] = 1; }); }
      Object.keys(boxes).forEach(function (k) {
        var b = boxes[k];
        var on = !lit || lit[k];
        b.g.style.opacity = on ? '' : 0.18;
        b.rect.style.fill = (st.focus === k || (!st.focus && step && step.focus === k)) ? b.col : '';
        b.g.classList.toggle('is-sel', st.focus === k || (!st.focus && !!step && step.focus === k));
        if (chips[k]) {
          chips[k].style.opacity = on ? '' : 0.35;
          chips[k].classList.toggle('is-sel', st.focus === k || (!st.focus && !!step && step.focus === k));
        }
      });
      edgeEls.forEach(function (x) {
        var on = !lit || (lit[x.e.u] && lit[x.e.v] && (!st.focus || x.e.u === st.focus || x.e.v === st.focus));
        x.el.style.opacity = !lit && spec.quietEdges ? 0.3 : on ? '' : 0.08;
      });
      showCard(byId[st.focus] || (step && byId[step.focus]) || null);
      prev.style.display = next.style.display = tour ? '' : 'none';
      prev.disabled = !tour || st.step === 0;
      next.disabled = !tour || st.step >= tour.steps.length - 1;
      clear.style.display = st.focus ? '' : 'none';
      ui.status.innerHTML = step ? '<b>' + (st.step + 1) + ' / ' + tour.steps.length + '.</b> ' + step.caption : (spec.intro || '');
    }
    render();
  }

  // Design lab: pick a product, snap one block into each slot, and see how the design holds up.
  //
  // <div class="sf" data-sf="lab" data-src="/data/<post>/<name>.json"></div>
  //
  // {
  //   "title", "sub",
  //   "dims": [{ "id", "label" }],                                   what a design is graded on
  //   "scenarioLabel", "needsNoun", "verdicts": [bad, caveat, good]     optional wording for non-product labs
  //   "scenarios": [{ "id", "name", "brief": "html", "needs": { dim: 0..3 }, "start": { slot: option } }],
  //   "slots": [{ "id", "label", "options": [{ "id", "label", "desc", "fx": { dim: delta } }] }],
  //   "rules": [{ "s": [scenario ids], "all": [option ids], "any": [option ids], "level": "bad" | "warn" | "good",
  //               "text": "html", "fix": "html", "link": [slug, title], "fx": { dim: delta } }]
  // }
  // A dimension starts at 5 out of 10, moves by each chosen option's fx and each matching rule's fx, and is
  // judged against how much the product needs it.
  function lab(root, spec) {
    var ui = D.frame(root, spec.title, spec.sub);
    var sc = spec.scenarios[0];
    var pick = {};

    var scField = h('div', { class: 'sf-field' }, [h('label', { text: spec.scenarioLabel || 'Build' })]);
    var scBtns = spec.scenarios.map(function (s) {
      var b = h('button', { class: 'sf-btn', type: 'button', text: s.name, onclick: function () { choose(s); } });
      scField.appendChild(b);
      return b;
    });
    ui.body.appendChild(scField);
    var brief = h('p', { class: 'sf-lab-brief' });
    ui.body.appendChild(brief);

    var slotBox = h('div', { class: 'sf-lab-slots' });
    var optBtns = {};
    spec.slots.forEach(function (slot) {
      var row = h('div', { class: 'sf-lab-slot' }, [h('p', { class: 'sf-rowlabel', text: slot.label })]);
      var opts = h('div', { class: 'sf-options' });
      slot.options.forEach(function (o) {
        var b = h('button', { class: 'sf-btn sf-lab-opt', type: 'button', title: o.desc || '', text: o.label, onclick: function () { pick[slot.id] = o.id; render(); } });
        optBtns[o.id] = { b: b, slot: slot.id };
        opts.appendChild(b);
      });
      row.appendChild(opts);
      slotBox.appendChild(row);
    });
    ui.body.appendChild(slotBox);

    var meters = h('div', { class: 'sf-lab-meters' });
    var verdict = h('p', { class: 'sf-lab-verdict' });
    var findings = h('ul', { class: 'sf-lab-findings' });
    ui.body.appendChild(h('div', { class: 'sf-lab-result' }, [verdict, meters, findings,
      h('p', { class: 'sf-note', text: spec.note || 'Grades are rules of thumb that encode common failure modes, not measurements of a real system. Real designs depend on numbers this lab leaves out.' })]));

    function choose(s) {
      sc = s;
      pick = {};
      Object.keys(s.start || {}).forEach(function (k) { pick[k] = s.start[k]; });
      spec.slots.forEach(function (slot) { if (!pick[slot.id]) pick[slot.id] = slot.options[0].id; });
      render();
    }

    function chosen() {
      var out = {};
      Object.keys(pick).forEach(function (k) { out[pick[k]] = 1; });
      return out;
    }

    function matches(r, on) {
      if (r.s && r.s.indexOf(sc.id) < 0) return false;
      if (r.all && !r.all.every(function (x) { return on[x]; })) return false;
      if (r.any && !r.any.some(function (x) { return on[x]; })) return false;
      return true;
    }

    function render() {
      scBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', spec.scenarios[i] === sc ? 'true' : 'false'); });
      brief.innerHTML = sc.brief;
      var on = chosen();
      Object.keys(optBtns).forEach(function (id) { optBtns[id].b.setAttribute('aria-pressed', on[id] ? 'true' : 'false'); });

      var score = {};
      spec.dims.forEach(function (d) { score[d.id] = 5; });
      function apply(fx) { Object.keys(fx || {}).forEach(function (k) { score[k] += fx[k]; }); }
      spec.slots.forEach(function (slot) {
        slot.options.forEach(function (o) { if (on[o.id]) apply(o.fx); });
      });
      var hits = spec.rules.filter(function (r) { return matches(r, on); });
      hits.forEach(function (r) { apply(r.fx); });

      meters.textContent = '';
      var total = 0, weight = 0, worst = 10;
      spec.dims.forEach(function (d) {
        var v = Math.max(0, Math.min(10, score[d.id]));
        var need = (sc.needs || {})[d.id] || 0;
        var bar = need ? Math.max(0, Math.min(10, 3 + 2 * need)) : 0;   // the level this product needs
        var tok = need && v < bar - 2 ? 'bad' : need && v < bar ? 'warn' : 'good';
        if (need) { total += v * need; weight += need; worst = Math.min(worst, v - bar); }
        meters.appendChild(h('div', { class: 'sf-lab-meter' }, [
          h('span', { class: 'sf-lab-dim', text: d.label + (need ? '' : ' (not critical)') }),
          h('span', { class: 'sf-lab-track' }, [
            h('span', { class: 'sf-lab-fill', style: 'width:' + v * 10 + '%;background:var(--sf-' + tok + ')' }),
            need ? h('span', { class: 'sf-lab-need', style: 'left:' + bar * 10 + '%', title: 'what this product needs' }) : null])
        ]));
      });

      var bad = hits.filter(function (r) { return r.level === 'bad'; }).length;
      var warn = hits.filter(function (r) { return r.level === 'warn'; }).length;
      verdict.textContent = '';
      var words = spec.verdicts || ['Will break in production', 'Works, with real caveats', 'Ship it'];
      var label = bad ? words[0] : (worst < 0 || warn > 1) ? words[1] : words[2];
      var tok = bad ? 'bad' : (worst < 0 || warn > 1) ? 'warn' : 'good';
      verdict.appendChild(h('span', { class: 'sf-lab-badge', style: 'background:var(--sf-' + tok + ')', text: label }));
      verdict.appendChild(document.createTextNode(' ' + (bad ? bad + ' serious problem' + (bad > 1 ? 's' : '') + '.' : warn ? warn + ' tradeoff' + (warn > 1 ? 's' : '') + ' to accept knowingly.' : 'Every requirement is met.') + ' The white marks show what this ' + (spec.needsNoun || 'product') + ' needs.'));

      findings.textContent = '';
      var order = { bad: 0, warn: 1, good: 2 };
      hits.sort(function (a, b) { return order[a.level] - order[b.level]; }).forEach(function (r) {
        var li = h('li', { class: 'sf-lab-f is-' + r.level }, [h('span', { class: 'sf-lab-tag', text: r.level === 'bad' ? 'Breaks' : r.level === 'warn' ? 'Tradeoff' : 'Good' }), h('span', { html: r.text })]);
        if (r.fix) li.appendChild(h('span', { class: 'sf-lab-fix', html: '<b>Try:</b> ' + r.fix }));
        if (r.link) li.appendChild(h('a', { class: 'sf-lab-link', href: '/posts/' + r.link[0] + '/' + (r.link[2] || ''), text: 'Why: ' + r.link[1] }));
        findings.appendChild(li);
      });
      if (!hits.length) findings.appendChild(h('li', { class: 'sf-lab-f' }, [h('span', { text: 'No specific interactions for this combination. Check the bars against the marks.' })]));
      ui.status.innerHTML = '';
    }
    choose(sc);
  }

  D.register('lab', function (root) {
    var src = root.getAttribute('data-src');
    root.textContent = 'Loading…';
    fetch(src).then(function (r) { return r.json(); }).then(function (spec) { lab(root, spec); }).catch(function (err) {
      root.textContent = 'This lab could not load.';
      if (window.console) console.error('lab', src, err);
    });
  });

  D.register('map', function (root) {
    var src = root.getAttribute('data-src');
    root.textContent = 'Loading…';
    fetch(src).then(function (r) { return r.json(); }).then(function (spec) { build(root, spec); }).catch(function (err) {
      root.textContent = 'This map could not load.';
      if (window.console) console.error('map', src, err);
    });
  });
})();
