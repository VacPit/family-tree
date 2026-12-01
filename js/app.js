/* ============================================================
   Семейное древо Босых — логика страницы
   ============================================================ */

(function () {
  "use strict";

  var data = window.FAMILY;
  var tree = document.getElementById("tree");
  var tooltip = document.getElementById("person-tooltip");

  if (!data || !data.people || !tree || !tooltip) {
    return;
  }

  var fields = {
    role: tooltip.querySelector('[data-tt="role"]'),
    name: tooltip.querySelector('[data-tt="name"]'),
    maiden: tooltip.querySelector('[data-tt="maiden"]'),
    meta: tooltip.querySelector('[data-tt="meta"]'),
    bio: tooltip.querySelector('[data-tt="bio"]')
  };

  var hoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var activeId = null;
  var activeCard = null;
  var rafId = 0;

  /* ---------- Вспомогательные функции ---------- */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pad(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function parseDate(iso) {
    var parts = String(iso).split("-");
    return {
      year: Number(parts[0]),
      month: Number(parts[1]),
      day: Number(parts[2])
    };
  }

  function formatDate(iso) {
    var date = parseDate(iso);
    return pad(date.day) + "." + pad(date.month) + "." + date.year;
  }

  function ageOf(iso) {
    var date = parseDate(iso);
    var now = new Date();
    var age = now.getFullYear() - date.year;
    var month = now.getMonth() + 1;

    if (month < date.month || (month === date.month && now.getDate() < date.day)) {
      age -= 1;
    }

    return age;
  }

  function yearsLabel(age) {
    var mod100 = age % 100;
    var mod10 = age % 10;

    if (mod100 >= 11 && mod100 <= 14) {
      return age + " лет";
    }
    if (mod10 === 1) {
      return age + " год";
    }
    if (mod10 >= 2 && mod10 <= 4) {
      return age + " года";
    }
    return age + " лет";
  }

  function num(value) {
    return Math.round(value * 10) / 10;
  }

  /* ---------- Разметка карточки ---------- */

  function cardMarkup(id, index) {
    var person = data.people[id];
    if (!person) {
      return "";
    }

    var maiden = person.maidenName
      ? '<span class="person__maiden">урожд. ' + escapeHtml(person.maidenName) + "</span>"
      : "";

    return [
      '<button class="person" type="button"',
      ' data-person="' + escapeHtml(id) + '"',
      ' data-tone="' + escapeHtml(person.tone || "self") + '"',
      ' style="--i:' + index + '"',
      ' aria-label="' + escapeHtml(person.fullName + ". " + (person.roleFull || person.role)) + '"',
      ' aria-describedby="person-tooltip">',
      '<span class="person__portrait" aria-hidden="true">',
      '<svg viewBox="0 0 200 200" focusable="false">',
      '<use href="#avatar-' + escapeHtml(person.gender) + '"></use>',
      "</svg>",
      "</span>",
      '<span class="person__role" aria-hidden="true">' + escapeHtml(person.role) + "</span>",
      '<span class="person__surname">' + escapeHtml(person.surname) + "</span>",
      '<span class="person__given">' + escapeHtml(person.given) + "</span>",
      '<span class="person__patronymic">' + escapeHtml(person.patronymic) + "</span>",
      maiden,
      "</button>"
    ].join("");
  }

  function coupleMarkup(label, firstId, secondId, baseIndex) {
    return [
      '<div class="couple">',
      '<p class="couple__label">' + escapeHtml(label) + "</p>",
      '<div class="couple__pair">',
      cardMarkup(firstId, baseIndex),
      cardMarkup(secondId, baseIndex + 1),
      "</div>",
      "</div>"
    ].join("");
  }

  tree.innerHTML = [
    '<svg class="branches" id="branches" aria-hidden="true" focusable="false" preserveAspectRatio="none"></svg>',
    '<div class="row row--grandparents">',
    coupleMarkup("Родители мамы", "grandpaM", "grandmaM", 0),
    coupleMarkup("Родители папы", "grandpaD", "grandmaD", 2),
    "</div>",
    '<div class="row row--parents">',
    cardMarkup("mom", 4),
    cardMarkup("dad", 5),
    "</div>",
    '<div class="row row--children">',
    cardMarkup("ivan", 6),
    cardMarkup("sister", 7),
    "</div>"
  ].join("");

  /* ---------- Ветви дерева (SVG) ---------- */

  var branches = document.getElementById("branches");
  var firstDraw = true;

  function offsetWithin(element, ancestor) {
    var x = 0;
    var y = 0;
    var node = element;

    while (node && node !== ancestor) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent;
    }

    return { x: x, y: y };
  }

  function cardGeometry(card) {
    var row = card.closest(".row");
    var treeRect = tree.getBoundingClientRect();
    var rowRect = row.getBoundingClientRect();
    var offset = offsetWithin(card, row);
    var width = card.offsetWidth;
    var height = card.offsetHeight;
    var x = rowRect.left - treeRect.left + offset.x;
    var y = rowRect.top - treeRect.top + offset.y;

    var portrait = card.querySelector(".person__portrait");
    var portraitOffset = offsetWithin(portrait, card);
    var px = x + card.clientLeft + portraitOffset.x + portrait.offsetWidth / 2;
    var py = y + card.clientTop + portraitOffset.y + portrait.offsetHeight / 2;

    return {
      x: x,
      y: y,
      width: width,
      height: height,
      cx: x + width / 2,
      top: y,
      px: px,
      py: py
    };
  }

  function branchPath(d, width) {
    return (
      '<path d="' + d + '" fill="none" stroke="url(#branch-stroke)" stroke-width="' +
      width + '" stroke-linecap="round" stroke-linejoin="round"></path>'
    );
  }

  function leafPath(x, y, angle, scale, fill, opacity) {
    return (
      '<path d="M0 0C5.5 -7 12 -7 16.5 0C12 7 5.5 7 0 0Z" transform="translate(' +
      num(x) + " " + num(y) + ") rotate(" + angle + ") scale(" + scale +
      ')" fill="' + fill + '" opacity="' + opacity + '"></path>'
    );
  }

  function branchToChild(node, child, sway) {
    var endX = child.cx;
    var endY = child.top + 12;
    var dy = endY - node.y;
    var shift = sway || 0;

    var d = [
      "M", num(node.x), num(node.y),
      "C", num(node.x + shift), num(node.y + dy * 0.4),
      num(endX - shift * 0.7), num(endY - dy * 0.34),
      num(endX), num(endY)
    ].join(" ");

    var angle = endX < node.x ? 195 : -15;

    return (
      branchPath(d, 2.7) +
      leafPath(endX, child.top - 2, angle, 0.85, "#7A9C68", 0.5) +
      leafPath(endX, child.top - 2, angle + 155, 0.6, "#B98A44", 0.35)
    );
  }

  function coupleBranches(a, b, child, sway) {
    var midX = (a.px + b.px) / 2;
    var lift = Math.max(10, Math.abs(b.px - a.px) * 0.06);
    var controlY = Math.min(a.py, b.py) - lift;
    var nodeY = a.py * 0.25 + controlY * 0.5 + b.py * 0.25;

    var d = [
      "M", num(a.px), num(a.py),
      "Q", num(midX), num(controlY),
      num(b.px), num(b.py)
    ].join(" ");

    var markup = branchPath(d, 3.0);
    markup += '<circle cx="' + num(midX) + '" cy="' + num(nodeY) + '" r="3.4" fill="#3C7A54"></circle>';
    markup += leafPath(midX + 2, nodeY - 2, -38, 0.75, "#7A9C68", 0.45);

    if (child) {
      markup += branchToChild({ x: midX, y: nodeY }, child, sway);
    }

    return markup;
  }

  function drawBranches() {
    if (!branches) {
      return;
    }

    var width = tree.clientWidth;
    var height = tree.clientHeight;

    if (!width || !height) {
      return;
    }

    branches.setAttribute("viewBox", "0 0 " + width + " " + height);
    branches.setAttribute("width", width);
    branches.setAttribute("height", height);

    var geometry = {};
    Array.prototype.forEach.call(tree.querySelectorAll(".person"), function (card) {
      geometry[card.getAttribute("data-person")] = cardGeometry(card);
    });

    var required = ["grandpaM", "grandmaM", "grandpaD", "grandmaD", "mom", "dad", "ivan", "sister"];
    for (var i = 0; i < required.length; i += 1) {
      if (!geometry[required[i]]) {
        return;
      }
    }

    var markup = "";

    markup += coupleBranches(geometry.grandpaM, geometry.grandmaM, geometry.mom, -14);
    markup += coupleBranches(geometry.grandpaD, geometry.grandmaD, geometry.dad, 14);

    /* Родители: ветвь между ними и две ветви к детям */
    var mom = geometry.mom;
    var dad = geometry.dad;
    var midX = (mom.px + dad.px) / 2;
    var lift = Math.max(10, Math.abs(dad.px - mom.px) * 0.05);
    var controlY = Math.min(mom.py, dad.py) - lift;
    var nodeY = mom.py * 0.25 + controlY * 0.5 + dad.py * 0.25;

    markup += branchPath(
      ["M", num(mom.px), num(mom.py), "Q", num(midX), num(controlY), num(dad.px), num(dad.py)].join(" "),
      3.2
    );
    markup += '<circle cx="' + num(midX) + '" cy="' + num(nodeY) + '" r="4" fill="#3C7A54"></circle>';
    markup += leafPath(midX + 2, nodeY - 3, -40, 0.85, "#7A9C68", 0.5);
    markup += leafPath(midX - 2, nodeY - 3, 140, 0.7, "#B98A44", 0.4);

    var parentNode = { x: midX, y: nodeY };
    markup += branchToChild(parentNode, geometry.ivan, 0);
    markup += branchToChild(parentNode, geometry.sister, 0);

    branches.innerHTML = markup;
    branches.classList.add("is-drawn");

    if (firstDraw) {
      firstDraw = false;

      if (!reducedMotion) {
        var paths = branches.querySelectorAll("path[stroke]");
        Array.prototype.forEach.call(paths, function (path, index) {
          var length = 0;
          try {
            length = path.getTotalLength();
          } catch (error) {
            length = 0;
          }
          if (!length) {
            return;
          }
          path.style.strokeDasharray = length + " " + length;
          path.style.strokeDashoffset = String(length);
          path.style.transition =
            "stroke-dashoffset 0.95s cubic-bezier(0.4, 0, 0.2, 1) " + (0.3 + index * 0.09) + "s";
          void path.getBoundingClientRect();
          path.style.strokeDashoffset = "0";
        });
      }
    }
  }

  var drawFrame = 0;

  function scheduleDraw() {
    if (drawFrame) {
      return;
    }
    drawFrame = window.requestAnimationFrame(function () {
      drawFrame = 0;
      drawBranches();
    });
  }

  /* ---------- Всплывающая карточка ---------- */

  function positionTooltip() {
    if (!activeCard) {
      return;
    }

    var rect = activeCard.getBoundingClientRect();
    var pad = 12;
    var gap = 10;
    var width = tooltip.offsetWidth;
    var height = tooltip.offsetHeight;

    var left = rect.left + rect.width / 2 - width / 2;
    left = Math.min(Math.max(left, pad), Math.max(pad, window.innerWidth - width - pad));

    var top = rect.top - height - gap;
    if (top < pad) {
      top = rect.bottom + gap;
    }
    if (top + height > window.innerHeight - pad) {
      top = Math.max(pad, window.innerHeight - height - pad);
    }

    tooltip.style.transform =
      "translate3d(" + Math.round(left) + "px, " + Math.round(top) + "px, 0)";
  }

  function fillTooltip(person) {
    fields.role.textContent = person.roleFull || person.role;
    fields.name.textContent = person.fullName;

    if (person.maidenName) {
      fields.maiden.textContent = "урождённая " + person.maidenName;
      fields.maiden.hidden = false;
    } else {
      fields.maiden.textContent = "";
      fields.maiden.hidden = true;
    }

    fields.meta.textContent = formatDate(person.born) + " · " + yearsLabel(ageOf(person.born));
    fields.bio.textContent = person.occupation + ". " + person.bio;
    tooltip.setAttribute("data-tone", person.tone || "self");
  }

  function showTooltip(id, card) {
    var person = data.people[id];
    if (!person) {
      return;
    }

    activeId = id;
    activeCard = card;
    fillTooltip(person);
    tooltip.classList.add("is-visible");
    tooltip.setAttribute("aria-hidden", "false");
    positionTooltip();
  }

  function hideTooltip() {
    activeId = null;
    activeCard = null;
    tooltip.classList.remove("is-visible");
    tooltip.setAttribute("aria-hidden", "true");
  }

  function onScrollOrResize() {
    if (!activeCard || rafId) {
      return;
    }

    rafId = window.requestAnimationFrame(function () {
      rafId = 0;
      if (activeCard) {
        positionTooltip();
      }
    });
  }

  /* ---------- События ---------- */

  var cards = tree.querySelectorAll(".person");

  Array.prototype.forEach.call(cards, function (card) {
    var id = card.getAttribute("data-person");

    card.addEventListener("pointerenter", function (event) {
      if (event.pointerType === "mouse") {
        showTooltip(id, card);
      }
    });

    card.addEventListener("pointerleave", function (event) {
      if (event.pointerType === "mouse") {
        hideTooltip();
      }
    });

    card.addEventListener("focus", function () {
      /* Только клавиатурный фокус: тап на телефоне тоже фокусирует кнопку
         и иначе открывал бы подсказку повторно. */
      if (card.matches(":focus-visible")) {
        showTooltip(id, card);
      }
    });

    card.addEventListener("blur", function () {
      hideTooltip();
    });

    card.addEventListener("click", function (event) {
      var fromTouch = event.pointerType === "touch";

      if (!fromTouch && hoverQuery.matches) {
        showTooltip(id, card);
        return;
      }

      if (activeId === id) {
        hideTooltip();
      } else {
        showTooltip(id, card);
      }
    });
  });

  document.addEventListener("pointerdown", function (event) {
    if (!activeCard) {
      return;
    }
    if (!activeCard.contains(event.target) && !tooltip.contains(event.target)) {
      hideTooltip();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && activeCard) {
      hideTooltip();
    }
  });

  window.addEventListener("scroll", onScrollOrResize, { passive: true, capture: true });
  window.addEventListener("resize", onScrollOrResize, { passive: true });
  window.addEventListener("orientationchange", hideTooltip, { passive: true });

  /* ---------- Появление дерева и перерисовка ветвей ---------- */

  function reveal() {
    tree.classList.add("is-revealed");
    scheduleDraw();
  }

  if (document.readyState === "complete" || document.readyState === "interactive") {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(reveal);
    });
  } else {
    document.addEventListener("DOMContentLoaded", function () {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(reveal);
      });
    });
  }

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(scheduleDraw).observe(tree);
  } else {
    window.addEventListener("resize", scheduleDraw, { passive: true });
  }

  window.addEventListener("load", scheduleDraw);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleDraw);
  }
})();
