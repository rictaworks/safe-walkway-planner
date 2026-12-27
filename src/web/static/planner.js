/* global document, window, fetch, CSS, Node, NodeFilter */
/*
 * Planner, reviewer and inspector pages: sends the forms and buttons to the internal API
 * (instructions.md 10.2). The text shown here comes from the message table of the page
 * (src/i18n/en.json), never from this file.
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

  /** Sets a value at a path, creating the objects on the way. */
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
    const indexed = keys.length > 0 && keys.every((key) => /^\d+$/.test(key));
    if (indexed) {
      return keys.sort((a, b) => Number(a) - Number(b)).map((key) => arrayed(value[key]));
    }
    keys.forEach((key) => {
      value[key] = arrayed(value[key]);
    });
    return value;
  }

  /**
   * The value of one input, in the type the API reads (data-kind on the input). Returns undefined
   * when the input has no answer yet. A number that does not parse is sent as text, so the API
   * refuses it with its error code instead of the page changing it.
   */
  function valueOf(element) {
    const kind = element.getAttribute("data-kind") || "text";
    if (kind === "checkbox") {
      return element.checked;
    }
    if (kind === "boolean") {
      return element.value === "true";
    }
    if (kind === "good") {
      return element.value === "" ? undefined : element.value === "true";
    }
    if (kind === "text-or-null") {
      const text = element.value.trim();
      return text === "" ? null : text;
    }
    if (kind === "number" || kind === "number-or-null") {
      const text = element.value.trim();
      if (text === "") {
        return kind === "number" ? "" : null;
      }
      const number = Number(text);
      return Number.isFinite(number) ? number : element.value;
    }
    return element.value;
  }

  /** Builds the request body of a form: every input with a name, with the detour switch applied. */
  function collect(form) {
    const body = {};
    let detourEnabled;
    form.querySelectorAll("input, select, textarea").forEach((element) => {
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
      const value = valueOf(element);
      if (value !== undefined) {
        assign(body, pathOf(element.name), value);
      }
    });
    // A list with no rows is still sent, as an empty array (the API needs the key).
    form.querySelectorAll("[data-array]").forEach((list) => {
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
    const init = { method, headers, credentials: "same-origin" };
    if (body !== undefined) {
      headers["content-type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    return fetch(url, init).then((response) =>
      response
        .json()
        .catch(() => ({}))
        .then((data) => ({ ok: response.ok, data })),
    );
  }

  /** The text of a failed request: the message of its error code. */
  function errorText(data) {
    const code = data && data.error;
    return (code && messages.errors[code]) || messages.errors.INTERNAL_ERROR;
  }

  /** Marks the input that the API refused (its field name, such as "detour.stepFree") and moves focus to it. */
  function markField(form, field) {
    if (!form) {
      return;
    }
    form.querySelectorAll("[aria-invalid]").forEach((element) => {
      element.removeAttribute("aria-invalid");
    });
    if (!field) {
      return;
    }
    const target = form.querySelector(`[name="${CSS.escape(field)}"]`);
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

  /**
   * Sends one request for a button. The page reloads after success when the button or its form
   * carries data-reload="true"; otherwise the saved message is shown.
   */
  function run(button, method, url, body) {
    const form = button.closest("form");
    const status = statusOf(button);
    const reload =
      button.getAttribute("data-reload") === "true" || (form !== null && form.getAttribute("data-reload") === "true");
    return send(method, url, body)
      .then((result) => {
        if (!result.ok) {
          markField(form, result.data && result.data.field);
          show(status, errorText(result.data));
          return;
        }
        if (reload) {
          window.location.reload();
          return;
        }
        show(status, messages.saved);
      })
      .catch(() => {
        show(status, messages.errors.INTERNAL_ERROR);
      });
  }

  /** Creates a plan on the evaluate page, then opens it (POST /api/plans). */
  function createPlan(button) {
    const status = statusOf(button);
    send("POST", button.getAttribute("data-api"))
      .then((result) => {
        if (!result.ok) {
          show(status, errorText(result.data));
          return;
        }
        window.location.href = `/plan/evaluate?plan=${encodeURIComponent(result.data.planId)}`;
      })
      .catch(() => {
        show(status, messages.errors.INTERNAL_ERROR);
      });
  }

  /** A new identifier for a new row, so that the server sees a new occupancy or sign. */
  function newId() {
    return `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  /**
   * Replaces the index and id placeholders in every attribute and every text of a fragment that
   * was cloned from a template. The row is built with DOM calls, never from a string of HTML.
   */
  function fillFragment(fragment, index, id) {
    const replace = (text) => text.replace(/__INDEX__/g, String(index)).replace(/__ID__/g, id);
    const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) {
        node.nodeValue = replace(node.nodeValue);
      } else {
        for (const attribute of node.attributes) {
          attribute.value = replace(attribute.value);
        }
      }
    }
    return fragment;
  }

  /** Adds a row from the template of the form. The index only has to be unique inside its list. */
  function addRow(button) {
    const form = button.closest("form");
    const target = button.getAttribute("data-target");
    const container = form.querySelector(`[data-rows="${target}"]`);
    const template = form.querySelector(`template[data-template="${target}"]`);
    const index = Number(container.getAttribute("data-next") || container.querySelectorAll(":scope > [data-row]").length);
    container.setAttribute("data-next", String(index + 1));
    const row = fillFragment(template.content.cloneNode(true), index, newId());
    container.appendChild(row);
  }

  /** Marks the chosen answer of one check item, and enables the record button once every item is answered. */
  function choose(button) {
    const form = button.closest("form");
    const input = form.querySelector(`input[name="${button.getAttribute("data-target")}"]`);
    input.value = button.getAttribute("data-value");
    button.parentElement.querySelectorAll("button").forEach((choice) => {
      choice.setAttribute("aria-pressed", choice === button ? "true" : "false");
    });
    const submit = form.querySelector('button[data-action="submit-form"][data-require-all="true"]');
    if (submit) {
      const answers = form.querySelectorAll('input[data-kind="good"]');
      submit.disabled = !Array.prototype.every.call(answers, (answer) => answer.value !== "");
    }
  }

  document.addEventListener("click", (event) => {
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
    } else if (action === "choose") {
      choose(button);
    } else if (action === "create-plan") {
      createPlan(button);
    } else if (action === "save-form" || action === "save-plan" || action === "submit-form") {
      const form = button.closest("form");
      run(button, form.getAttribute("data-method"), form.getAttribute("data-api"), collect(form));
    } else if (action === "post" || action === "submit-plan") {
      const body = button.getAttribute("data-body");
      run(button, button.getAttribute("data-method") || "POST", button.getAttribute("data-api"), body === null ? undefined : JSON.parse(body));
    }
  });
})();
