/* Weektide — site script. No dependencies, no tracking.
   Every block is optional: it looks for its element and leaves quietly if
   the page doesn't have one. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Header: hairline once the page has scrolled ---------- */
  (function () {
    var head = $(".site-head");
    if (!head) { return; }
    var update = function () { head.classList.toggle("stuck", window.scrollY > 8); };
    update();
    window.addEventListener("scroll", update, { passive: true });
  })();

  /* ---------- Mobile menu ---------- */
  (function () {
    var sheet = $("#menu");
    var toggle = $("#menu-open");
    if (!sheet || !toggle || typeof sheet.showModal !== "function") { return; }
    toggle.addEventListener("click", function () { sheet.showModal(); });
    sheet.addEventListener("click", function (e) {
      if (e.target === sheet || e.target.closest("[data-close]") || e.target.closest("a")) { sheet.close(); }
    });
  })();

  /* ---------- Reveal on scroll ---------- */
  (function () {
    var targets = $$(".rv");
    if (!targets.length) { return; }
    var show = function (el) { el.classList.add("in"); };
    if (reduceMotion || !("IntersectionObserver" in window)) { targets.forEach(show); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { show(entry.target); io.unobserve(entry.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    targets.forEach(function (el) { io.observe(el); });
    /* Safety net: nothing the viewport has reached may stay invisible
       (print, restored scroll positions, anchor jumps). */
    var rescue = function () {
      var pending = 0;
      targets.forEach(function (el) {
        if (el.classList.contains("in")) { return; }
        if (el.getBoundingClientRect().top < window.innerHeight) { show(el); } else { pending += 1; }
      });
      if (!pending) { window.clearInterval(timer); }
    };
    var timer = window.setInterval(rescue, 1000);
    window.addEventListener("beforeprint", function () { targets.forEach(show); });
  })();

  /* ---------- Anonymous download counter ----------
     A fire-and-forget ping when the DMG link is clicked. The endpoint stores
     a timestamped row and nothing else. It can never block the download. */
  (function () {
    var API_URL = "https://weektide-api-7a9482.azurewebsites.net";
    $$('a[href$="Weektide.dmg"]').forEach(function (link) {
      link.addEventListener("click", function () {
        try {
          fetch(API_URL + "/api/telemetry/download", {
            method: "POST",
            keepalive: true,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind: "dmg" })
          }).catch(function () {});
        } catch (e) { /* ignore */ }
      });
    });
  })();

  /* ---------- Hero roster: three weeks, no two alike ----------
     Blocks are [start, end, label] in 24-hour decimals. The "both free"
     window is computed from the blocks, never hand-placed. */
  (function () {
    var root = $("#roster");
    if (!root) { return; }

    var DAY_START = 6, DAY_END = 24;        // the visible axis
    var WAKE_FROM = 7, WAKE_TO = 22;        // where "free" is worth counting
    var MIN_FREE = 5;                       // hours
    var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    var WEEKS = [
      { you: [[[7, 15.5, "Placement"]], [[7, 15.5, "Placement"]], [[10, 12, "Lecture"], [14, 17, "Lab"]], [[7, 15.5, "Placement"]], [[21, 24, "Night"]], [], [[12, 20, "Shift"]]],
        them: [[[9, 17, "Work"]], [[13, 21, "Late"]], [[13, 21, "Late"]], [], [[9, 17, "Work"]], [[7, 15, "Early"]], []] },
      { you: [[], [[14, 22, "Late shift"]], [[14, 22, "Late shift"]], [[9, 12, "Exam"]], [[7, 15.5, "Placement"]], [[7, 15, "Shift"]], []],
        them: [[[9, 17, "Work"]], [[7, 15, "Early"]], [[7, 15, "Early"]], [], [[13, 21, "Late"]], [[12, 20, "Work"]], []] },
      { you: [[[21, 24, "Night"]], [[21, 24, "Night"]], [[13, 15, "Lecture"]], [[7, 15.5, "Placement"]], [[7, 15.5, "Placement"]], [], [[12, 20, "Shift"]]],
        them: [[[9, 17, "Work"]], [[9, 17, "Work"]], [[13, 21, "Late"]], [[7, 15, "Early"]], [], [[9, 13, "Work"]], [[9, 17, "Work"]]] }
    ];

    var pct = function (t) { return ((t - DAY_START) / (DAY_END - DAY_START) * 100).toFixed(2) + "%"; };
    var clock = function (t) {
      var h = Math.floor(t), m = Math.round((t - h) * 60);
      var suffix = h >= 12 && h < 24 ? "pm" : "am";
      var h12 = h % 12 === 0 ? 12 : h % 12;
      return h12 + (m ? ":" + (m < 10 ? "0" : "") + m : "") + " " + suffix;
    };

    /* Longest stretch inside waking hours that neither person has blocked. */
    var freeWindow = function (a, b) {
      var blocks = a.concat(b).map(function (x) { return [x[0], x[1]]; })
        .sort(function (p, q) { return p[0] - q[0]; });
      var best = null, cursor = WAKE_FROM;
      var consider = function (from, to) {
        from = Math.max(from, WAKE_FROM); to = Math.min(to, WAKE_TO);
        if (to - from >= MIN_FREE && (!best || to - from > best[1] - best[0])) { best = [from, to]; }
      };
      blocks.forEach(function (blk) {
        consider(cursor, blk[0]);
        cursor = Math.max(cursor, blk[1]);
      });
      consider(cursor, WAKE_TO);
      return best;
    };

    var place = function (el, from, to) {
      el.style.setProperty("--l", pct(from));
      el.style.setProperty("--w", (parseFloat(pct(to)) - parseFloat(pct(from))).toFixed(2) + "%");
      el.classList.remove("off");
    };

    var rows = $$(".rrow", root);
    var tabs = $$(".roster-tabs button", root);
    var summary = $("#roster-summary", root);
    var current = 0;

    var render = function (index) {
      var week = WEEKS[index];
      var windows = [];
      rows.forEach(function (row, d) {
        var free = $(".free", row);
        var you = $$(".bar.you", row);
        var them = $$(".bar.them", row);
        [[you, week.you[d]], [them, week.them[d]]].forEach(function (pair) {
          pair[0].forEach(function (el, i) {
            var blk = pair[1][i];
            if (!blk) { el.classList.add("off"); el.style.setProperty("--w", "0%"); return; }
            place(el, blk[0], blk[1]);
            el.textContent = blk[2];
          });
        });
        var win = freeWindow(week.you[d], week.them[d]);
        if (win) { place(free, win[0], win[1]); windows.push({ day: d, from: win[0], to: win[1] }); }
        else { free.classList.add("off"); }
      });
      tabs.forEach(function (tab, i) { tab.setAttribute("aria-pressed", i === index ? "true" : "false"); });
      if (summary) {
        var longest = windows.slice().sort(function (p, q) { return (q.to - q.from) - (p.to - p.from); })[0];
        summary.innerHTML = longest
          ? "<strong>Both free " + windows.length + " time" + (windows.length === 1 ? "" : "s") + ".</strong> Longest: "
            + DAYS[longest.day] + ", " + clock(longest.from) + " to " + clock(longest.to) + "."
          : "<strong>No long stretch together this week.</strong>";
      }
      current = index;
    };

    render(0);

    /* Cycle on its own until someone takes the wheel. */
    var timer = null;
    var stop = function () { if (timer) { window.clearInterval(timer); timer = null; } };
    var start = function () {
      if (reduceMotion || timer) { return; }
      timer = window.setInterval(function () { render((current + 1) % WEEKS.length); }, 4200);
    };
    var userTook = false;
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { userTook = true; stop(); render(i); });
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        if (userTook) { return; }
        if (entries[0].isIntersecting) { start(); } else { stop(); }
      }, { threshold: 0.35 }).observe(root);
    } else { start(); }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { stop(); } else if (!userTook) { start(); }
    });
  })();

  /* ---------- Showcase: tabbed screenshots ---------- */
  (function () {
    var root = $("#showcase");
    if (!root) { return; }
    var tabs = $$('[role="tab"]', root);
    var macShots = $$(".window img", root);
    var phoneShots = $$(".handset-screen img", root);
    var caption = $("#showcase-cap", root);
    var win = $(".window", root);

    var select = function (index, focus) {
      tabs.forEach(function (tab, i) {
        var on = i === index;
        tab.setAttribute("aria-selected", on ? "true" : "false");
        tab.tabIndex = on ? 0 : -1;
        if (on && focus) { tab.focus(); }
      });
      macShots.forEach(function (img, i) { img.classList.toggle("on", i === index); });
      phoneShots.forEach(function (img, i) { img.classList.toggle("on", i === index); });
      var tab = tabs[index];
      if (caption) { caption.textContent = tab.getAttribute("data-caption"); }
      if (win) {
        win.setAttribute("data-full", macShots[index].getAttribute("data-full"));
        win.setAttribute("data-caption", tab.getAttribute("data-caption"));
        win.setAttribute("aria-label", "Enlarge screenshot: " + macShots[index].alt);
      }
    };
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(i, false); });
      tab.addEventListener("keydown", function (e) {
        var next = null;
        if (e.key === "ArrowRight") { next = (i + 1) % tabs.length; }
        if (e.key === "ArrowLeft") { next = (i - 1 + tabs.length) % tabs.length; }
        if (e.key === "Home") { next = 0; }
        if (e.key === "End") { next = tabs.length - 1; }
        if (next !== null) { e.preventDefault(); select(next, true); }
      });
    });
  })();

  /* ---------- Quick add: a small port of the app's parser ----------
     Same syntax as the app: #tag, @list, !high / !med / !low, "for 45m",
     "every month", times and days in plain words. */
  (function () {
    var input = $("#qa-input");
    if (!input) { return; }

    var WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    var WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    var MONTH_RE = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

    var startOfDay = function (d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
    var addDays = function (d, n) { var c = new Date(d); c.setDate(c.getDate() + n); return c; };

    var parse = function (text, now) {
      var s = " " + text + " ";
      var out = { title: "", date: null, hasTime: false, priority: 0, tags: [], list: null, repeat: null, minutes: null };
      /* Take the first match out of the working string; the leading space stays. */
      var take = function (re, fn) {
        var m = re.exec(s);
        if (!m) { return false; }
        if (fn(m) === false) { return false; }
        s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
        return true;
      };
      var END = "(?=[\\s,.])";

      while (take(/\s#([\p{L}\p{N}_-]+)/u, function (m) { out.tags.push(m[1]); })) { /* every tag */ }
      take(/\s[@~]([\p{L}\p{N}_-]+)/u, function (m) { out.list = m[1]; });

      take(/\s(?:!high|!h|!3|p1)(?=\s)/i, function () { out.priority = 3; });
      take(/\s(?:!med(?:ium)?|!m|!2|p2)(?=\s)/i, function () { out.priority = 2; });
      take(/\s(?:!low|!l|!1|p3)(?=\s)/i, function () { out.priority = 1; });

      take(new RegExp("\\sfor\\s+(\\d+(?:\\.\\d+)?)\\s?(hours?|hrs?|h|minutes?|mins?|m)" + END, "i"), function (m) {
        var value = parseFloat(m[1]);
        out.minutes = /^h/i.test(m[2]) ? Math.round(value * 60) : Math.round(value);
      });

      /* Recurrence first, so "every monday" isn't read as a date. */
      var unitWord = { day: "day", week: "week", month: "month", year: "year" };
      var simple = [
        [/\s(?:every\s?day|daily)(?=\s)/i, "Every day"],
        [/\s(?:every\s?week|weekly)(?=\s)/i, "Every week"],
        [/\s(?:every\s?month|monthly)(?=\s)/i, "Every month"],
        [/\s(?:every\s?year|yearly|annually)(?=\s)/i, "Every year"]
      ];
      simple.forEach(function (pair) { take(pair[0], function () { out.repeat = { label: pair[1] }; }); });
      take(/\severy\s+(\d+)\s+(day|week|month|year)s?(?=\s)/i, function (m) {
        var n = parseInt(m[1], 10);
        if (!n) { return false; }
        out.repeat = { label: "Every " + (n === 1 ? "" : n + " ") + unitWord[m[2].toLowerCase()] + (n === 1 ? "" : "s") };
      });
      take(/\severy\s+(sun|mon|tue|wed|thu|fri|sat)[a-z]*(?=\s)/i, function (m) {
        var wd = WEEKDAYS.indexOf(m[1].toLowerCase());
        out.repeat = { label: "Every " + WEEKDAY_NAMES[wd], weekday: wd };
      });

      /* Time of day */
      var time = null;
      take(/\snoon(?=\s)/i, function () { time = [12, 0]; });
      take(/\smidnight(?=\s)/i, function () { time = [0, 0]; });
      take(new RegExp("\\s(?:at\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?\\s?(am|pm)" + END, "i"), function (m) {
        var hour = parseInt(m[1], 10);
        if (hour < 1 || hour > 12) { return false; }
        var pm = m[3].toLowerCase() === "pm";
        if (pm && hour !== 12) { hour += 12; }
        if (!pm && hour === 12) { hour = 0; }
        time = [hour, m[2] ? parseInt(m[2], 10) : 0];
      });
      if (!time) {
        take(new RegExp("\\s(?:at\\s+)?(\\d{1,2}):(\\d{2})" + END), function (m) {
          var hour = parseInt(m[1], 10), minute = parseInt(m[2], 10);
          if (hour > 23 || minute > 59) { return false; }
          time = [hour, minute];
        });
      }
      if (!time) {
        take(new RegExp("\\sat\\s+(\\d{1,2})" + END, "i"), function (m) {
          var hour = parseInt(m[1], 10);
          if (hour > 23) { return false; }
          time = [hour, 0];
        });
      }

      /* Day */
      var today = startOfDay(now);
      var day = null;
      [["day after tomorrow", 2], ["today", 0], ["tonight", 0], ["tomorrow", 1], ["tmr", 1]].forEach(function (pair) {
        take(new RegExp("\\s" + pair[0] + END, "i"), function () { day = addDays(today, pair[1]); });
      });
      take(new RegExp("\\sin\\s+(\\d+)\\s+(day|week|month)s?" + END, "i"), function (m) {
        var n = parseInt(m[1], 10), unit = m[2].toLowerCase();
        if (unit === "month") { day = new Date(today.getFullYear(), today.getMonth() + n, today.getDate()); }
        else { day = addDays(today, unit === "week" ? n * 7 : n); }
      });
      take(new RegExp("\\snext\\s+week" + END, "i"), function () {
        var monday = addDays(today, -((today.getDay() + 6) % 7));
        day = addDays(monday, 7);
      });
      take(new RegExp("\\snext\\s+month" + END, "i"), function () {
        day = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      });
      take(new RegExp("\\s(next\\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)" + END, "i"), function (m) {
        var wd = WEEKDAYS.indexOf(m[2].toLowerCase().slice(0, 3));
        var d = today;
        for (var i = 0; i < 8; i += 1) { d = addDays(d, 1); if (d.getDay() === wd) { break; } }
        day = d;
      });
      var monthDay = function (monthText, dayText) {
        var month = MONTHS.indexOf(monthText.toLowerCase().slice(0, 3));
        var n = parseInt(dayText, 10);
        if (month < 0 || n < 1 || n > 31) { return false; }
        var candidate = new Date(today.getFullYear(), month, n);
        if (candidate < today) { candidate = new Date(today.getFullYear() + 1, month, n); }
        day = candidate;
      };
      take(new RegExp("\\s(" + MONTH_RE + ")\\s+(\\d{1,2})" + END, "i"), function (m) { return monthDay(m[1], m[2]); });
      take(new RegExp("\\s(\\d{1,2})\\s+(" + MONTH_RE + ")" + END, "i"), function (m) { return monthDay(m[2], m[1]); });

      var explicit = day !== null;
      if (!day && out.repeat && typeof out.repeat.weekday === "number") {
        var d = today;
        for (var i = 0; i < 7; i += 1) { if (d.getDay() === out.repeat.weekday) { break; } d = addDays(d, 1); }
        day = d; explicit = true;
      }
      if (!day && time) { day = today; }
      if (day) {
        if (time) {
          day = new Date(day.getFullYear(), day.getMonth(), day.getDate(), time[0], time[1]);
          if (!explicit && day < now) { day = addDays(day, 1); }
          out.hasTime = true;
        }
        out.date = day;
      }
      if (out.repeat && !out.date) { out.date = today; }

      out.title = s.replace(/\s+/g, " ").trim();
      return out;
    };

    var esc = function (text) {
      return text.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
    };
    var formatDay = function (date, now) {
      var diff = Math.round((startOfDay(date) - startOfDay(now)) / 86400000);
      if (diff === 0) { return "Today"; }
      if (diff === 1) { return "Tomorrow"; }
      var label = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
      return date.getFullYear() === now.getFullYear() ? label : label + " " + date.getFullYear();
    };
    var formatTime = function (date) {
      var h = date.getHours(), m = date.getMinutes();
      return (h % 12 === 0 ? 12 : h % 12) + (m ? ":" + (m < 10 ? "0" : "") + m : "") + " " + (h < 12 ? "am" : "pm");
    };
    var formatMinutes = function (min) {
      if (min < 60) { return min + " min"; }
      var h = Math.floor(min / 60), r = min % 60;
      return h + " h" + (r ? " " + r + " min" : "");
    };

    var title = $("#qa-title");
    var cells = { when: $("#qa-when"), repeat: $("#qa-repeat"), tags: $("#qa-tags"), list: $("#qa-list"), pri: $("#qa-pri"), dur: $("#qa-dur") };
    var PRIORITY = [null, ["Low", "p1"], ["Medium", "p2"], ["High", "p3"]];
    var RING = ["", "var(--tide)", "var(--sun)", "var(--coral-bright)"];

    var set = function (cell, html) {
      if (!cell) { return; }
      cell.innerHTML = html || "&mdash;";
      cell.classList.toggle("none", !html);
    };

    var render = function () {
      var now = new Date();
      var r = parse(input.value, now);
      title.textContent = r.title || "Type a task above";
      title.classList.toggle("empty", !r.title);
      title.style.setProperty("--pri", RING[r.priority] || "");
      set(cells.when, r.date ? "<b>" + esc(formatDay(r.date, now)) + (r.hasTime ? ", " + formatTime(r.date) : "") + "</b>" : "");
      set(cells.repeat, r.repeat ? "<b>" + esc(r.repeat.label) + "</b>" : "");
      set(cells.tags, r.tags.map(function (t) { return "<b>#" + esc(t) + "</b>"; }).join(""));
      set(cells.list, r.list ? "<b>" + esc(r.list) + "</b>" : "");
      set(cells.pri, r.priority ? '<b class="' + PRIORITY[r.priority][1] + '">' + PRIORITY[r.priority][0] + "</b>" : "");
      set(cells.dur, r.minutes ? "<b>" + formatMinutes(r.minutes) + "</b>" : "");
    };

    /* Types the opening example by itself, once, when it scrolls into view. */
    var typing = null;
    var cancelTyping = function () { if (typing) { window.clearTimeout(typing); typing = null; } };
    var typeOut = function (text) {
      cancelTyping();
      if (reduceMotion) { input.value = text; render(); return; }
      var i = 0;
      input.value = "";
      var step = function () {
        i += 1;
        input.value = text.slice(0, i);
        render();
        if (i < text.length) { typing = window.setTimeout(step, 34 + Math.random() * 46); } else { typing = null; }
      };
      step();
    };

    input.addEventListener("input", function () { cancelTyping(); render(); });
    input.addEventListener("focus", cancelTyping);
    $$("[data-qa]").forEach(function (btn) {
      btn.addEventListener("click", function () { typeOut(btn.getAttribute("data-qa")); });
    });

    var opening = input.getAttribute("data-example") || "";
    input.value = opening;
    render();
    if (!reduceMotion && "IntersectionObserver" in window) {
      var seen = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) { return; }
        seen.disconnect();
        if (document.activeElement !== input && input.value === opening) { typeOut(opening); }
      }, { threshold: 0.6 });
      seen.observe(input);
    }
  })();

  /* ---------- Reef timer: 25 minutes, played back in a few seconds ---------- */
  (function () {
    var root = $("#timer");
    if (!root) { return; }
    var ring = $(".ring", root);
    var clock = $("#timer-clock", root);
    var note = $("#timer-note", root);
    var stages = $$(".timer-stage img", root);
    var LENGTH = 2 * Math.PI * 47;
    var SESSION = 25 * 60;
    var PLAY = 11000, HOLD = 2600;

    ring.style.strokeDasharray = LENGTH;
    var paint = function (p) {
      ring.style.strokeDashoffset = LENGTH * (1 - p);
      var left = Math.round(SESSION * (1 - p));
      var m = Math.floor(left / 60), s = left % 60;
      clock.textContent = (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
      var stage = Math.min(stages.length - 1, Math.floor(p * stages.length));
      stages.forEach(function (img, i) { img.classList.toggle("on", i === stage); });
      note.textContent = p >= 1 ? "Settled into your reef" : "Sea Sprout, growing";
    };

    if (reduceMotion) { paint(1); return; }
    paint(0);

    var startTime = null, raf = null, running = false;
    var frame = function (now) {
      if (!running) { return; }
      if (startTime === null) { startTime = now; }
      var elapsed = (now - startTime) % (PLAY + HOLD);
      paint(Math.min(1, elapsed / PLAY));
      raf = window.requestAnimationFrame(frame);
    };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        var visible = entries[0].isIntersecting;
        if (visible && !running) { running = true; startTime = null; raf = window.requestAnimationFrame(frame); }
        if (!visible && running) { running = false; window.cancelAnimationFrame(raf); }
      }, { threshold: 0.3 }).observe(root);
    } else { running = true; raf = window.requestAnimationFrame(frame); }
  })();

  /* ---------- Lightbox for screenshots ---------- */
  (function () {
    var box = $("#lightbox");
    if (!box || typeof box.showModal !== "function") { return; }
    var img = $("img", box);
    var cap = $("figcaption", box);
    $$("[data-full]").forEach(function (trigger) {
      trigger.addEventListener("click", function () {
        var inner = $("img.on", trigger) || $("img", trigger);
        img.src = trigger.getAttribute("data-full");
        img.alt = inner ? inner.alt : "";
        var text = trigger.getAttribute("data-caption") || "";
        cap.textContent = text;
        cap.hidden = !text;
        box.showModal();
      });
    });
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target === img || e.target.closest("[data-close]") || e.target.tagName === "FIGURE") { box.close(); }
    });
    box.addEventListener("close", function () { img.removeAttribute("src"); });
  })();
})();
