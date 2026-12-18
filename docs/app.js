// Spark Terminal website — small progressive enhancements only.
// The page works fully without JavaScript.
(function () {
  "use strict";

  // Mark the nav link for the section currently in view.
  var links = Array.prototype.slice.call(
    document.querySelectorAll('.site-header nav a[href^="#"]')
  );
  if (!("IntersectionObserver" in window) || links.length === 0) return;

  var byId = {};
  links.forEach(function (link) {
    byId[link.getAttribute("href").slice(1)] = link;
  });

  var observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        var link = byId[entry.target.id];
        if (!link) return;
        if (entry.isIntersecting) {
          links.forEach(function (other) {
            other.removeAttribute("aria-current");
          });
          link.setAttribute("aria-current", "true");
        }
      });
    },
    { rootMargin: "-40% 0px -55% 0px" }
  );

  Object.keys(byId).forEach(function (id) {
    var section = document.getElementById(id);
    if (section) observer.observe(section);
  });
})();

// Scroll reveals + starfield (clean-room Ferrum-style motion).
(function () {
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var els = document.querySelectorAll(".reveal, .rules-list, .steps");
  els.forEach(function (el) {
    Array.prototype.forEach.call(el.parentElement ? el.parentElement.children : [], function(){});
  });
  // stagger siblings
  document.querySelectorAll(".cards").forEach(function (grid) {
    Array.prototype.forEach.call(grid.children, function (c, i) { c.style.setProperty("--i", i % 3); });
  });
  document.querySelectorAll(".rules-list li, .steps li").forEach(function (li, i) {
    li.style.setProperty("--i", i % 6);
  });
  if (reduced || !("IntersectionObserver" in window)) {
    els.forEach(function (el) { el.classList.add("is-in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  }
  // Starfield hero canvas
  var canvas = document.getElementById("stars");
  if (!canvas || reduced) return;
  var ctx = canvas.getContext("2d"), stars = [], raf;
  function size() {
    var r = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.min(r.width, 1400); canvas.height = Math.min(r.height, 900);
    var n = Math.min(140, Math.floor(canvas.width / 9));
    stars = Array.from({ length: n }, function () {
      return { x: Math.random() * canvas.width, y: Math.random() * canvas.height,
               r: Math.random() * 1.6 + .3, s: Math.random() * .25 + .05, tw: Math.random() * 6.28 };
    });
  }
  function draw(t) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    stars.forEach(function (st) {
      st.y -= st.s; if (st.y < 0) st.y = canvas.height;
      ctx.globalAlpha = .35 + .65 * Math.abs(Math.sin(t / 900 + st.tw));
      ctx.fillStyle = "#8ddcff";
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.283); ctx.fill();
    });
    raf = requestAnimationFrame(draw);
  }
  size(); raf = requestAnimationFrame(draw);
  window.addEventListener("resize", size);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(draw);
  });
})();
