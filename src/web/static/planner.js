/* global document, window, fetch, CSS */
/*
 * Planner pages: sends the forms to the internal API (instructions.md 10.2).
 * The text shown here comes from the message table of the page (src/i18n/en.json), never from this file.
 */
(function () {
  "use strict";

  const messages = JSON.parse(document.getElementById("page-messages").textContent);
  const tokenMeta = document.querySelector('meta[name="csrf-token"]');
  const token = tokenMeta ? tokenMeta.getAttribute("content") : "";

  /** Splits a field name such as "occupancies[0].kind" into its keys and indexes. */
  function pathOf(name) {
    const parts = [];
    const pattern = /([^.[\]]+)|\[(\d+)\]/g;
    let match = pattern.exec(name);
    while (match !== null) {
      parts.push(match[2] !== undefined ? Number(match[2]) : match[1]);
      match = pattern.exec(name);
    }
    return parts;
  }

  /** Sets a value at a path. Indexed parts are kept as objects, and turned into arrays by arrayed(). */
  function assign(target, parts, value) {
    let node = target;
    for (let i = 0; i < parts.length - 1; i += 1) {
      if (node[parts[i]] === undefined) {
        node[parts[i]] = {};
      }
      node = node[parts[i]];
    }
    node[parts[parts.length - 1]] = value;
  }

  /** Turns objects whose keys are all indexes into arrays, in index order, so that removed rows leave no gap. */
  function arrayed(value) {
    if (value === null || typeof value !== "object") {
      return value;
    }
    const keys = Object.keys(value);
    const indexed = keys.length > 0 && keys.every(function (key) {
      return /^\d+$/.test(key);
    });
    if (indexed) {
      return keys
        .sort(function (a, b) {
          return Number(a) - Number(b);
        })
        .map(function (key) {
          return arrayed(value[key]);
        });
    }
    keys.forEach(function (key) {
      value[key] = arrayed(value[key]);
    });
    return value;
  }

  /** The value of one input, in the type the API reads (set by data-kind on the input). */
  function valueOf(element) {
    const kind = element.getAttribute("data-kind") || "text";
    if (kind === "checkbox") {
      return element.checked;
    }
    if (kind === "boolean") {
      return element.value === "true";
    }
    if (kind === "number") {
      return element.value === "" ? "" : Number(element.value);
    }
    if (kind === "number-or-null") {
      return element.value === "" ? null : Number(element.value);
    }
    return element.value;
  }

  /** Builds the request body of a form: every input with a name, with the detour switch applied. */
  function collect(form) {
    const body = {};
    let detourEnabled;
    const elements = form.querySelectorAll("input, select, textarea");
    elements.forEach(function (element) {
      if (!element.name || element.disabled) {
        return;
      }
      if (element.type === "radio" && !element.checked) {
        return;
      }
      if (element.name === "detour.enabled") {
        detourEnabled = element.checked;
        return;
      }
      assign(body, pathOf(element.name), valueOf(element));
    });
    // A list with no rows is still sent, as an empty array (the API needs the key).
  const lists = form.querySelectorAll("[data-array]");
  lists.forEach(function (list) {
    const parts = pathOf(list.getAttribute("data-array"));
    let node = body;
    for (let i = 0; i < parts.length - 1; i += 1) {
      if (node[parts[i]] === undefined) {
        node[parts[i]] = {};
      }
      node = node[parts[i]];
    }
    if (node[parts[parts.length - 1]] === undefined) {
      node[parts[parts.length - 1]] = [];
    }
  });
  if (detourEnabled === false) {
      body.detour = null;
    }
    const root = form.getAttribute("data-root");
    if (root === null || root === "") {
      return arrayed(body);
    }
    return arrayed(body)[root] || [];
  }

  /** Sends a request to the API with the CSRF token of the page. */
  function send(method, url, body) {
    const headers = { "x-csrf-token": token };
    const init = { method: method, headers: headers, credentials: "same-origin" };
    if (body !== undefined) {
      headers["content-type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    return fetch(url, init).then(function (response) {
      return response.json().catch(function () {
        return {};
      }).then(function (data) {
        return { ok: response.ok, data: data };
      });
    });
  }

  /** The text of a failed request: the message of its error code. */
  function errorText(data) {
    const code = data && data.error;
    return (code && messages.errors[code]) || messages.errors.INTERNAL_ERROR;
  }

  /** Marks the input that the API refused (its field name, such as "detour.stepFree") and moves focus to it. */
  function markField(form, field) {
    form.querySelectorAll("[aria-invalid]").forEach(function (element) {
      element.removeAttribute("aria-invalid");
    });
    if (!field) {
      return;
    }
    const target = form.querySelector('[name="' + CSS.escape(field) + '"]');
    if (target) {
      target.setAttribute("aria-invalid", "true");
      target.focus();
    }
  }

  function statusOf(element) {
    const scope = element.closest("form") || element.parentElement;
    return scope ? scope.querySelector("[data-status]") : null;
  }

  function show(element, text) {
    if (element) {
      element.textContent = text;
    }
  }

  function failed(element) {
    return function () {
      show(element, messages.errors.INTERNAL_ERROR);
    };
  }

  function saveForm(button) {
    const form = button.closest("form");
    const status = statusOf(button);
    const method = form.getAttribute("data-method");
    const url = form.getAttribute("data-api");
    send(method, url, collect(form))
      .then(function (result) {
        if (!result.ok) {
          markField(form, result.data && result.data.field);
          show(status, errorText(result.data));
          return;
        }
        if (url.indexOf("/api/plans/") === 0) {
          window.location.reload();
          return;
        }
        show(status, messages.saved);
      })
      .catch(failed(status));
  }

  function submitPlan(button) {
    const status = statusOf(button);
    send("POST", button.getAttribute("data-api"))
      .then(function (result) {
        if (!result.ok) {
          show(status, errorText(result.data));
          return;
        }
        window.location.reload();
      })
      .catch(failed(status));
  }

  function createPlan(button) {
    const status = statusOf(button);
    send("POST", button.getAttribute("data-api"))
      .then(function (result) {
        if (!result.ok) {
          show(status, errorText(result.data));
          return;
        }
        window.location.href = "/plan/evaluate?plan=" + encodeURIComponent(result.data.planId);
      })
      .catch(failed(status));
  }

  /** A new identifier for a new row, so that the server sees a new occupancy or sign. */
  function newId() {
    return "row-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  /** Adds a row from the template of the form. The index only has to be unique inside its list. */
  function addRow(button) {
    const form = button.closest("form");
    const target = button.getAttribute("data-target");
    const container = form.querySelector('[data-rows="' + target + '"]');
    const template = form.querySelector('template[data-template="' + target + '"]');
    const index = Number(container.getAttribute("data-next") || container.querySelectorAll(":scope > [data-row]").length);
    container.setAttribute("data-next", String(index + 1));
    const html = template.innerHTML.replace(/__INDEX__/g, String(index)).replace(/__ID__/g, newId());
    container.insertAdjacentHTML("beforeend", html);
  }

  document.addEventListener("click", function (event) {
    const target = event.target;
    const button = target && target.closest ? target.closest("button[data-action]") : null;
    if (button === null) {
      return;
    }
    const action = button.getAttribute("data-action");
    if (action === "add-row") {
      addRow(button);
    } else if (action === "remove-row") {
      const row = button.closest("[data-row]");
      if (row) {
        row.remove();
      }
    } else if (action === "save-form" || action === "save-plan") {
      saveForm(button);
    } else if (action === "submit-plan") {
      submitPlan(button);
    } else if (action === "create-plan") {
      createPlan(button);
    }
  });
})();
