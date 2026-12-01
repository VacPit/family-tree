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

  var canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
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
      '<span class="bond" aria-hidden="true"></span>',
      cardMarkup(secondId, baseIndex + 1),
      "</div>",
      "</div>"
    ].join("");
  }

  tree.innerHTML = [
    '<div class="row row--grandparents">',
    coupleMarkup("Родители мамы", "grandpaM", "grandmaM", 0),
    coupleMarkup("Родители папы", "grandpaD", "grandmaD", 2),
    "</div>",
    '<div class="row row--parents">',
    '<span class="stub stub--a" aria-hidden="true"></span>',
    '<span class="stub stub--b" aria-hidden="true"></span>',
    cardMarkup("mom", 4),
    '<span class="bond" aria-hidden="true"></span>',
    cardMarkup("dad", 5),
    "</div>",
    '<div class="trunk" aria-hidden="true"></div>',
    '<div class="row row--children">',
    '<span class="stub stub--a" aria-hidden="true"></span>',
    '<span class="stub stub--b" aria-hidden="true"></span>',
    cardMarkup("ivan", 6),
    cardMarkup("sister", 7),
    "</div>"
  ].join("");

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
      showTooltip(id, card);
    });

    card.addEventListener("blur", function () {
      hideTooltip();
    });

    card.addEventListener("click", function () {
      if (canHover) {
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

  /* ---------- Появление дерева ---------- */

  function reveal() {
    tree.classList.add("is-revealed");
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
})();
